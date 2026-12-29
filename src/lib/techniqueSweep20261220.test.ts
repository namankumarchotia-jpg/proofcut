import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok(Array.isArray(v) && v.includes(e), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  abDemoDeriveAudit, captionOcclusionAudit, cliffhangerPayoffAudit,
  coverFirstFramePromiseAudit, diegeticAsmrAudit, jointAngleAnnotationAudit,
  missingEquipmentHookAudit, priorPollVerdictAudit, recipeCompressionAudit,
  selfDialogueMnemonicAudit, shapeGeometryAudit, shortsRetroLinkAudit,
  silentSetupMicroPairsAudit, skinToneRangeGradeAudit,
  sweep20261220PromptBlock, tensionShiftOverlayAudit,
  wrongPatternChecklistAudit,
} from './techniqueSweep20261220';

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);

describe('sweep 20261220', () => {
  test('shape geometry + contact dots', () => {
    expect(codes(shapeGeometryAudit({ verbalOnly: true })))
      .toContain('shape_verbal_only_form_script');
    expect(shapeGeometryAudit({
      shapeName: 'arrow', contactPoints: ['palm base', 'fingertips'],
      cameraAngle: 'overhead', progression: ['narrow', 'wide'],
    }).issues).toEqual([]);
  });
  test('prior-poll inset verdict', () => {
    expect(codes(priorPollVerdictAudit({ variants: ['a', 'b'] })))
      .toContain('poll_verdict_before_vote');
    expect(priorPollVerdictAudit({
      variants: ['a', 'b'], voteResultPresent: true, labelsSupplied: true,
      insetReplay: true, verdicts: ['steady', 'wobbly'], winner: 'a',
    }).issues).toEqual([]);
  });
  test('wrong-pattern checklist', () => {
    expect(codes(wrongPatternChecklistAudit({
      steps: [{ label: 'feet' }, { label: 'brace', onScreenCue: true, performable: true }],
    }))).toContain('form_fix_step_not_cued_or_performable');
    expect(wrongPatternChecklistAudit({
      wrongPatternName: 'good-morning squat', faultyShown: true, costStated: true,
      steps: [{ label: 'feet', onScreenCue: true, performable: true },
        { label: 'brace', onScreenCue: true, performable: true }],
      fullCorrectRep: true,
    }).issues).toEqual([]);
  });
  test('diegetic ASMR', () => {
    expect(codes(diegeticAsmrAudit({ processSounds: ['sizzle'] })))
      .toContain('diegetic_process_sounds_low');
    expect(diegeticAsmrAudit({
      bgmMuted: true, voiceMuted: true,
      processSounds: ['cutting', 'mixing', 'sizzling'],
      finishedFirstFrame: true, finishedLastFrame: true, cutsOnSoundEvents: true,
    }).issues).toEqual([]);
  });
  test('missing-equipment hook', () => {
    expect(codes(missingEquipmentHookAudit({ missingItem: 'oven' })))
      .toContain('without_x_no_visible_substitute');
    expect(missingEquipmentHookAudit({
      missingItem: 'oven', substituteVisible: true,
      timeOrTempStamp: '35 min steam', methodGenuinelyRemoves: true,
    }).issues).toEqual([]);
  });
  test('A/B demo then derive', () => {
    expect(codes(abDemoDeriveAudit({
      question: 'which is bigger', simultaneousAB: true, verdictBeforeDerivation: true,
      demoLabels: ['mass', 'radius'], derivationLabels: ['mass', 'radius', 'omega'],
      demoValues: ['2'], derivationValues: ['2', '9'],
    }))).toContain('ab_demo_new_numbers_in_derivation');
    expect(abDemoDeriveAudit({
      question: 'which is bigger', simultaneousAB: true, verdictBeforeDerivation: true,
      demoLabels: ['mass'], derivationLabels: ['mass'],
      demoValues: ['2'], derivationValues: ['2'],
    }).issues).toEqual([]);
  });
  test('tension-shift overlay', () => {
    expect(codes(tensionShiftOverlayAudit({
      tensionFrom: 'lower back', tensionTo: 'glutes', overlayMuscle: 'quads',
    }))).toContain('tension_overlay_muscle_mismatch');
    expect(tensionShiftOverlayAudit({
      tensionFrom: 'lower back', tensionTo: 'glutes', overlayMuscle: 'glutes',
      guideAngleWrongDeg: 30, guideAngleRightDeg: 55, correctedTargetLit: true,
    }).issues).toEqual([]);
  });
  test('silent setup micro-pairs', () => {
    expect(codes(silentSetupMicroPairsAudit({
      pairs: [{ wrongSec: 4, rightSec: 4 }], narrationPresent: true,
    }))).toContain('setup_pair_too_long');
    expect(silentSetupMicroPairsAudit({
      pairs: [{ wrongSec: 2, rightSec: 2, cameraSame: true, contactGlow: true }],
      markersPresent: true,
    }).issues).toEqual([]);
  });
  test('joint-angle annotation', () => {
    expect(codes(jointAngleAnnotationAudit({
      variable: 'spine angle', cameraAngle: 'front', angleValueClaimed: true,
    }))).toContain('joint_angle_claim_no_annotation');
    expect(jointAngleAnnotationAudit({
      variable: 'spine angle', cameraAngle: 'side',
      angleValueClaimed: true, annotationLinePresent: true, muscleShading: true,
    }).issues).toEqual([]);
  });
  test('recipe compression', () => {
    expect(codes(recipeCompressionAudit({
      steps: [{ kind: 'dead_prep', treatment: 'speedup' },
        { kind: 'waiting', treatment: 'realtime' }],
      runtimeSec: 60,
    }))).toContain('recipe_dead_prep_sped_up');
    expect(recipeCompressionAudit({
      steps: [{ kind: 'dead_prep', treatment: 'skip' },
        { kind: 'transformation', treatment: 'speedup' }],
      runtimeSec: 60, midReengagement: true, payoffAtEnd: true,
    }).issues).toEqual([]);
  });
  test('self-dialogue mnemonic chart', () => {
    expect(codes(selfDialogueMnemonicAudit({
      roles: ['student', 'teacher'], taughtItems: ['a', 'b'], chartItems: ['b', 'a'],
    }))).toContain('dialogue_chart_mismatch');
    expect(selfDialogueMnemonicAudit({
      roles: ['student', 'teacher'], costumeColourDistinguishes: true,
      taughtItems: ['a', 'b'], chartItems: ['a', 'b'],
      chartHoldSec: 3, savePrompt: true,
    }).issues).toEqual([]);
  });
  test('cover-first-frame promise + diagnostic', () => {
    const bad = coverFirstFramePromiseAudit({
      coverSubject: 'cake', firstSceneSubject: 'kitchen',
      ctrHigh: true, introRetentionHigh: false,
    });
    expect(codes(bad)).toContain('cover_first_subject_mismatch');
    assert.ok(bad.diagnostic?.includes('promise mismatch'));
    expect(coverFirstFramePromiseAudit({
      promiseLine: 'cake without oven', coverSubject: 'cake', firstSceneSubject: 'cake',
      coverClaimTokens: ['cake', 'no oven'], firstSceneTokens: ['cake', 'no oven'],
      coverWordsImmediately: true, changedHalvesPerTest: 1,
    }).issues).toEqual([]);
  });
  test('cliffhanger pull vs payoff', () => {
    expect(codes(cliffhangerPayoffAudit({
      nextPartPullScore: 9, thisPartPayoffScore: 3,
    }))).toContain('cliffhanger_pull_without_payoff');
    expect(cliffhangerPayoffAudit({
      nextPartPullScore: 8, thisPartPayoffScore: 7,
      openQuestionAdvanced: true, endingDevice: 'door opens',
      previousEndingDevices: ['phone rings'],
    }).issues).toEqual([]);
  });
  test('shorts retro-link chain', () => {
    expect(codes(shortsRetroLinkAudit({
      parts: [{ partNumber: 1, published: true, title: 'Hook part 1' },
        { partNumber: 2, published: false, title: 'Hook part 2' }],
      relatedLinks: [{ fromPart: 1, toPart: 2 }],
      playlistOrder: [2, 1], advancedAccess: true,
    }))).toContain('shorts_link_to_unpublished');
    expect(shortsRetroLinkAudit({
      parts: [{ partNumber: 1, published: true, title: 'Hook part 1' },
        { partNumber: 2, published: true, title: 'Hook part 2' }],
      relatedLinks: [{ fromPart: 1, toPart: 2 }],
      playlistOrder: [1, 2], advancedAccess: true,
    }).issues).toEqual([]);
  });
  test('caption occlusion priority', () => {
    const bad = captionOcclusionAudit({
      placements: [{ region: 'face', startSec: 1, endSec: 3 },
        { region: 'title', startSec: 0, endSec: 2 }],
    });
    expect(codes(bad)).toContain('caption_occludes_face');
    expect(bad.occlusionSecondsByRegion.face).toBe(2);
    expect(captionOcclusionAudit({
      placements: [{ region: 'logo', startSec: 0, endSec: 2 },
        { region: 'title', startSec: 5, endSec: 7 }],
    }).issues).toEqual([]);
  });
  test('skin-tone range grade', () => {
    const bad = skinToneRangeGradeAudit({
      faces: [{ hueDeviation: 2 }, { hueDeviation: 18, isDarkest: true, shadowCrushed: true }],
      gradeOrder: ['saturation', 'hue', 'white balance'], meanOnly: true,
    });
    expect(codes(bad)).toContain('skin_darkest_face_shadow_crushed');
    expect(bad.hueDeviationRange).toBe(16);
    expect(skinToneRangeGradeAudit({
      faces: [{ hueDeviation: 2 }, { hueDeviation: 5, isDarkest: true }],
      gradeOrder: ['white balance', 'hue', 'saturation'],
    }).issues).toEqual([]);
  });
  test('prompt block conditional rules + no invented figures', () => {
    const fit = sweep20261220PromptBlock({ niche: 'fitness form', goal: 'fix squat' });
    assert.ok(fit.includes('shape'));
    assert.ok(fit.includes('never invent'));
    assert.ok(!fit.includes('diegetic'));
    const food = sweep20261220PromptBlock({ niche: 'food recipe', goal: 'asmr cooking' });
    assert.ok(food.includes('diegetic'));
    assert.ok(food.includes('Human approval gate unchanged'));
    const series = sweep20261220PromptBlock({ niche: 'story', goal: 'series cliffhanger part 2' });
    assert.ok(series.includes('next_part_pull'));
    assert.ok(series.includes('nothing auto-posts'));
  });
});
