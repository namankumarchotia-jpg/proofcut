import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok((Array.isArray(v) && v.includes(e)) || (typeof v === 'string' && typeof e === 'string' && v.includes(e)), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  reactionAnchorAudit, donationAlertInterruptAudit, characterSelectColourAudit,
  bareHandSpectacleAudit, dirtyWaterProofAudit, groutGridProgressAudit,
  rhythmicAsmrGridAudit, foleySubstitutionAudit, reviewProofFirstAudit,
  documentarySixPlotAudit, endingFirstAudit, motionDesignPrinciplesAudit,
  constantMicroMovementAudit, lyricalBgmMaskingAudit, loudnessDialogueRatioAudit,
  eyesClosedScriptAudit, interpolatedRetrievalAudit, synchronisedSignallingAudit,
  sweep20261225PromptBlock, SWEEP_20261225_ADVISORY,
} from './techniqueSweep20261225';

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);

describe('sweep 20261225', () => {
  test('advisory only', () => {
    expect(SWEEP_20261225_ADVISORY.publishes).toBe(false);
    expect(SWEEP_20261225_ADVISORY.providerCalls).toBe(0);
  });
  test('reaction anchor + donation alert fabrication gate', () => {
    expect(codes(reactionAnchorAudit({ presentedAsOwn: true }))).toContain('anchor_false_ownership');
    expect(reactionAnchorAudit({ facecamLocked: true, cutsOnReactionPeak: true, scoredByExpressionFirst: true, footageOwnedOrLicensed: true }).issues).toEqual([]);
    expect(codes(donationAlertInterruptAudit({ alertFabricated: true }))).toContain('alert_fabricated');
  });
  test('character-select colour + bare-hand safety', () => {
    expect(codes(characterSelectColourAudit({ looks: [{ colour: 'red', lightingColour: 'blue', labelColour: 'red' }] }))).toContain('look_colour_mismatch');
    expect(codes(bareHandSpectacleAudit({ instructsImitation: true }))).toContain('spectacle_unsafe_imitation');
  });
  test('dirty-water + grout grid', () => {
    expect(codes(dirtyWaterProofAudit({ hasBeforeAfter: true, wasteBeatCount: 0 }))).toContain('cleaning_no_waste_proof');
    expect(codes(groutGridProgressAudit({ lockedFrame: true }))).toContain('grid_remainder_hidden');
    expect(groutGridProgressAudit({ lockedFrame: true, finishedAndUnfinishedVisible: true, monotonicGrowth: true }).issues).toEqual([]);
  });
  test('asmr grid + foley licence', () => {
    expect(codes(rhythmicAsmrGridAudit({ triggerTimesMs: [0, 500, 2000, 2400, 5000], competingBgmOrVoice: true }))).toContain('asmr_trigger_irregular');
    expect(codes(foleySubstitutionAudit({ actions: [{ contactVisible: true, syncedSound: false }] }))).toContain('foley_contact_silent');
    expect(codes(foleySubstitutionAudit({ actions: [{}] }))).toContain('foley_licence_unrecorded');
  });
  test('review proof-first merged + doc spine + ending-first', () => {
    expect(codes(reviewProofFirstAudit({ firstScene: 'box', fadeInOpening: true, specListOnly: true }))).toContain('review_no_proof_first');
    expect(codes(reviewProofFirstAudit({ firstScene: 'demo', namedProblem: false }))).toContain('review_no_problem_solution');
    expect(codes(documentarySixPlotAudit({ beats: ['opening'], inventedEvents: true }))).toContain('doc_invented_events');
    expect(codes(endingFirstAudit({ beatsServeEnding: [true, false] }))).toContain('story_beat_not_serving_ending');
  });
  test('motion principles + micro-movement', () => {
    expect(codes(motionDesignPrinciplesAudit({ linearEasingEntrance: true, secondaryLayers: 3 }))).toContain('motion_linear_easing');
    expect(codes(constantMicroMovementAudit({ staticHoldSec: 3, idleMotion: false }))).toContain('explainer_static_hold');
  });
  test('lyrical bgm + LDR ceiling', () => {
    expect(codes(lyricalBgmMaskingAudit({ bgmVocalFlag: 'intelligible-lyrics', overlapsNarration: true }))).toContain('bgm_lyrics_mask_speech');
    expect(lyricalBgmMaskingAudit({ bgmVocalFlag: 'none', overlapsNarration: true }).issues).toEqual([]);
    expect(codes(loudnessDialogueRatioAudit({ programmeLufs: -14, dialogueLufs: -22 }))).toContain('ldr_ceiling_exceeded');
    expect(loudnessDialogueRatioAudit({ programmeLufs: -16, dialogueLufs: -19 }).issues).toEqual([]);
  });
  test('eyes-closed + retrieval + signalling', () => {
    expect(codes(eyesClosedScriptAudit({ lines: ['look at this'], sightOnlyFacts: ['price card'] }))).toContain('script_sight_only_facts');
    expect(codes(interpolatedRetrievalAudit({ retrievalBeats: 1, holdSec: 2, answerVisibleDuringHold: true, answerableFromEarlier: true }))).toContain('retrieval_answer_visible');
    expect(codes(synchronisedSignallingAudit({ denseVisualHoldSec: 5, simultaneousHighlights: 2 }))).toContain('signalling_no_cue');
  });
  test('prompt block niche routing + no invented figures', () => {
    const p = sweep20261225PromptBlock({ niche: 'gaming stream clips', goal: 'compilation' });
    expect(p).toContain('facecam locked');
    expect(p).toContain('never fabricate alerts');
    expect(p).toContain('never invent');
    expect(p).toContain('nothing auto-publishes');
    expect(sweep20261225PromptBlock({ niche: 'product review' })).toContain('proof/demo first');
  });
});
