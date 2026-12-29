import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok(Array.isArray(v) && v.includes(e), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  captionChunkSpecAudit, captionCutCollisionAudit, chosenSimilarityAudit,
  conditionDoseCardAudit, continuousAuditAudit, correctionStackAudit,
  cueEndWrapUpAudit, denseSaveSheetAudit, dualFontCaptionAudit,
  firstFrameMagnetAudit, heroLastOrderingAudit, jumpCutMaskAudit,
  layerAccumulationAudit, materialStateChainAudit, mistakenRuleAudit,
  motionOnsetAudit, ownerDayLedgerAudit, storyBeatAudit,
  sweep20261222PromptBlock, SWEEP_20261222_ADVISORY,
} from './techniqueSweep20261222';

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);

describe('sweep 20261222', () => {
  test('advisory only', () => {
    expect(SWEEP_20261222_ADVISORY.publishes).toBe(false);
    expect(SWEEP_20261222_ADVISORY.providerCalls).toBe(0);
  });
  test('continuous audit', () => {
    expect(codes(continuousAuditAudit({ cues: ['a','b','c','d','e'], stagedFaults: true })))
      .toContain('continuous_audit_no_disclosure');
    expect(continuousAuditAudit({ cues: ['arms','hips'], intensityProofFinal: true }).issues).toEqual([]);
  });
  test('condition dose card', () => {
    expect(codes(conditionDoseCardAudit({ movements: [{ name: 'x' }] })))
      .toContain('dose_card_missing_dose');
    expect(conditionDoseCardAudit({
      conditionTitle: 'Knee pain', movements: [{ name: 'x', sets: 3, reps: 10 }],
      scopeLimitsLine: 'Helps some people; see a clinician if pain persists',
    }).issues).toEqual([]);
  });
  test('layer + state chain', () => {
    expect(codes(layerAccumulationAudit({ setupShown: true, layers: [{ stateChange: false }] })))
      .toContain('layer_no_reveal');
    expect(codes(materialStateChainAudit({ shots: [{ materialState: 'raw' }, { materialState: 'raw' }] })))
      .toContain('state_chain_same_state_repeat');
    expect(materialStateChainAudit({ shots: [{ materialState: 'raw' }, { materialState: 'fried' }] }).issues).toEqual([]);
  });
  test('mistaken rule + save sheet', () => {
    expect(codes(mistakenRuleAudit({ inferredRule: 'smaller from bigger' })))
      .toContain('mistaken_rule_unverified');
    expect(codes(denseSaveSheetAudit({ pairs: 5, minTypePxAtPhoneWidth: 10, saveForBanner: 'save for exam' })))
      .toContain('save_sheet_illegible');
  });
  test('owner ledger', () => {
    expect(codes(ownerDayLedgerAudit({ ownerFaceOpen: true, realJobsShown: 2 })))
      .toContain('owner_ledger_no_client_proof');
    expect(ownerDayLedgerAudit({
      ownerFaceOpen: true, realJobsShown: 3, clientProofInsert: true,
      landmarkDirections: 'Opposite the bus stand',
    }).issues).toEqual([]);
  });
  test('caption typography', () => {
    expect(codes(dualFontCaptionAudit({ chunks: [{ emphasisWords: 2 }] })))
      .toContain('dual_font_too_many_emphasis');
    expect(codes(captionChunkSpecAudit({ chunks: [{ chars: 30, durationSec: 0.8, lines: 2 }] })))
      .toContain('caption_chunk_too_long');
    expect(captionChunkSpecAudit({ chunks: [{ chars: 18, durationSec: 1.4, lines: 1 }] }).issues).toEqual([]);
  });
  test('correction stack', () => {
    expect(codes(correctionStackAudit({ lookAppliedBeforeNormalise: true })))
      .toContain('grade_filter_before_normalise');
    expect(codes(correctionStackAudit({ sourceBitDepth: 8, wbCorrectionStrength: 1 })))
      .toContain('grade_8bit_wb_overcorrection');
    expect(correctionStackAudit({ neutralOffset: 0.01, sourceBitDepth: 8, wbCorrectionStrength: 0.7 }).issues).toEqual([]);
  });
  test('jump cut ladder', () => {
    expect(codes(jumpCutMaskAudit({ cuts: [{ mask: 'punch-in', resolutionHeadroomPct: 100, audioFadeFrames: 0 }] })))
      .toContain('jump_cut_punchin_no_headroom');
    expect(jumpCutMaskAudit({ cuts: [{ mask: 'b-roll', audioFadeFrames: 2 }] }).issues).toEqual([]);
  });
  test('story beats', () => {
    expect(codes(storyBeatAudit({ transitions: ['and then','and then','and'], payoffDefinedFirst: true })))
      .toContain('story_and_then_chain');
    expect(codes(storyBeatAudit({
      transitions: ['but','so','but'], sentenceWordCounts: [8,8,8,8,8],
      payoffDefinedFirst: true, segments: 4, visualOnlyBeats: 1,
    }))).toContain('story_uniform_sentence_lengths');
    expect(storyBeatAudit({
      transitions: ['but','so'], sentenceWordCounts: [3,12,5,15,4],
      payoffDefinedFirst: true, segments: 4, visualOnlyBeats: 2,
    }).issues).toEqual([]);
  });
  test('cue-end + caption-cut', () => {
    expect(codes(cueEndWrapUpAudit({ cues: [{ text: 'the answer is not 42', cps: 28 }] })))
      .toContain('cue_end_key_token_buried');
    expect(cueEndWrapUpAudit({ cues: [{ text: '42 is the answer here', cps: 28 }] }).issues).toEqual([]);
    expect(codes(captionCutCollisionAudit({ cueStartsMs: [1100], cutTimesMs: [1000] })))
      .toContain('caption_cut_collision');
    expect(captionCutCollisionAudit({ cueStartsMs: [1000], cutTimesMs: [1000] }).issues).toEqual([]);
  });
  test('first frame + similarity + ordering + motion', () => {
    expect(codes(firstFrameMagnetAudit({ facePresent: true, textBlocks: 3 })))
      .toContain('first_frame_magnet_competition');
    expect(codes(chosenSimilarityAudit({ genericAgeGenderOnly: true })))
      .toContain('similarity_age_gender_only');
    expect(codes(heroLastOrderingAudit({ itemCount: 6, heroIndex: 2, honestRanking: true })))
      .toContain('hero_in_middle_third');
    expect(codes(heroLastOrderingAudit({ itemCount: 6, heroIndex: 5, honestRanking: false })))
      .toContain('ordering_dishonest_rank');
    expect(codes(motionOnsetAudit({ interrupts: [{ motionOnsetMs: 1000, newElementMs: 1050 }] })))
      .toContain('motion_onset_new_object_pairing');
  });
  test('prompt block niche routing + no invented figures', () => {
    const block = sweep20261222PromptBlock({ niche: 'fitness coaching' });
    assert.ok(block.includes('condition-led'));
    assert.ok(block.includes('never invent'));
    assert.ok(block.includes('Human approval gate unchanged'));
    const edu = sweep20261222PromptBlock({ niche: 'maths education' });
    assert.ok(edu.includes('mistaken internal rule'));
  });
});
