import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok((Array.isArray(v) && v.includes(e)) || (typeof v === 'string' && typeof e === 'string' && v.includes(e)), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  doubterQuoteRoomAnswerAudit, heirloomRevealAudit, contaminationToolLadderAudit,
  expertEnsembleMatrixAudit, timedObjectionDemolitionAudit, dontDoSameTaskSwapAudit,
  credentialScaffoldLadderAudit, binaryMisclassificationVoxpopAudit, storyFrameFacelessAudit,
  popOvershootCaptionAudit, curveByJobAudit, emphasisByDuplicateAudit,
  eyelineCornerReactionAudit, silenceRepeatCutAudit, styleGuideWorkflowAudit,
  nostalgiaCollectiveCallAudit, addressGoalMatchAudit, hostCueBalanceAudit,
  tempoLoadCompensationAudit, disclosureFormatAudit, seriesStructureStabilityAudit,
  captionScriptGazeAudit, sweep20261231PromptBlock, SWEEP_20261231_ADVISORY,
} from './techniqueSweep20261231';
const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);
describe('sweep 20261231', () => {
  test('advisory only', () => {
    expect(SWEEP_20261231_ADVISORY.publishes).toBe(false);
    expect(SWEEP_20261231_ADVISORY.providerCalls).toBe(0);
  });
  test('doubter quote + heirloom + contamination', () => {
    expect(codes(doubterQuoteRoomAnswerAudit({ beforeSpaceCount: 1 }))).toContain('doubter_few_befores');
    expect(doubterQuoteRoomAnswerAudit({ quotedObjectionFirstFrame: true, beforeSpaceCount: 4, afterMatchesEachBeforeSameOrder: true }).issues).toEqual([]);
    expect(codes(heirloomRevealAudit({ revealToCameraOnly: true }))).toContain('heirloom_no_recipient');
    expect(codes(contaminationToolLadderAudit({ musicOverProcess: true }))).toContain('contamination_music_over_process');
  });
  test('expert ensemble credentials fail + timed objection measured fail', () => {
    const e = expertEnsembleMatrixAudit({});
    expect(e.issues.find((i) => i.code === 'ensemble_credentials_unverified')?.severity).toBe('fail');
    expect(expertEnsembleMatrixAudit({ practitionerCount: 4, twoTimeSlots: true, listBesideSpeaker: true, consensusClose: true, credentialsVerified: true }).issues).toEqual([]);
    const t = timedObjectionDemolitionAudit({ unmeasuredTimeClaim: true });
    expect(t.issues.find((i) => i.code === 'measured_claim_only')?.severity).toBe('fail');
  });
  test('swap + credential scaffold + voxpop consent fail', () => {
    expect(codes(dontDoSameTaskSwapAudit({}))).toContain('same_task_contrast');
    expect(credentialScaffoldLadderAudit({}).issues.find((i) => i.code === 'credential_unverifiable')?.severity).toBe('fail');
    expect(binaryMisclassificationVoxpopAudit({}).issues.find((i) => i.code === 'voxpop_consent_unrecorded')?.severity).toBe('fail');
    expect(binaryMisclassificationVoxpopAudit({ identicalQuestionWording: true, correctionCaptioned: true, trueCaseLast: true, consentRecorded: true }).issues).toEqual([]);
  });
  test('story frame verbatim fail + pop overshoot + curve by job', () => {
    expect(storyFrameFacelessAudit({}).issues.find((i) => i.code === 'story_frame_verbatim_lift')?.severity).toBe('fail');
    expect(popOvershootCaptionAudit({ startScalePct: 70, peakScalePct: 110, settleScalePct: 100, totalFrames: 7 }).issues).toEqual([]);
    expect(codes(popOvershootCaptionAudit({ totalFrames: 20 }))).toContain('pop_overshoot_sluggish');
    expect(codes(curveByJobAudit({}))).toContain('curve_job_undeclared');
  });
  test('emphasis + eyeline + silence repeat silent-deletion fail + style guide', () => {
    expect(codes(emphasisByDuplicateAudit({ emphasisedWordsPerLine: 5 }))).toContain('emphasis_overuse');
    expect(codes(eyelineCornerReactionAudit({}))).toContain('eyeline_corner');
    expect(silenceRepeatCutAudit({}).issues.find((i) => i.code === 'repeat_deletion_silent')?.severity).toBe('fail');
    expect(codes(styleGuideWorkflowAudit({}))).toContain('style_guide_no_library');
  });
  test('nostalgia + address routing + host cue fail', () => {
    expect(codes(nostalgiaCollectiveCallAudit({ soloReminiscenceOnly: true }))).toContain('nostalgia_collective_call');
    expect(codes(addressGoalMatchAudit({ goal: 'transformation' }))).toContain('address_goal_match');
    expect(addressGoalMatchAudit({ goal: 'community', directAddressBeats: true }).issues).toEqual([]);
    expect(hostCueBalanceAudit({ goal: 'sales', relatabilityCueCount: 2, expertiseCueCount: 0 }).issues.find((i) => i.code === 'host_cue_no_expertise')?.severity).toBe('fail');
  });
  test('tempo load + disclosure fail + series structure + caption script', () => {
    expect(codes(tempoLoadCompensationAudit({ bgmBpm: 140, shotsPer10s: 8, captionCps: 24 }))).toContain('tempo_load_compensation');
    expect(tempoLoadCompensationAudit({ bgmBpm: 140, shotsPer10s: 8, compensationApplied: true }).issues).toEqual([]);
    expect(disclosureFormatAudit({ sponsored: true, buriedStatementOnly: true }).issues.find((i) => i.code === 'disclosure_buried_statement')?.severity).toBe('fail');
    expect(disclosureFormatAudit({ sponsored: true, platformPaidLabel: true, inVideoDisclosureEarly: true, captionHashtag: true }).issues).toEqual([]);
    expect(codes(seriesStructureStabilityAudit({}))).toContain('series_structure_stability');
    expect(codes(captionScriptGazeAudit({ audienceProfileDeclared: true, faceCarriesHook: true, captionScriptPullsGaze: true }))).toContain('caption_script_face_competition');
  });
  test('prompt block niche routing + figure honesty + override', () => {
    const p = sweep20261231PromptBlock({ niche: 'skincare clinic', goal: 'routine' });
    expect(p).toContain('expert-ensemble matrix');
    expect(p).toContain('never invent');
    expect(p).toContain('Human approval gate unchanged');
    const f = sweep20261231PromptBlock({ niche: 'faceless story', goal: 'reaction', userOverrideMode: 'keep my ending' });
    expect(f).toContain('binary misclassification');
    expect(f).toContain('User override preserved');
  });
});
