import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTechnicalChecks,
  canApproveReel,
  evaluateStrangerCritique,
  runCalibrationYardstick,
  shouldPassToday,
} from './critiqueRules';

test('evaluateStrangerCritique passes strong reels above all thresholds', () => {
  const res = evaluateStrangerCritique({
    hook2SecScore: 8,
    soundOffReadabilityScore: 8.5,
    voiceAuthenticityScore: 8,
    originalityVsSlopScore: 7.5,
    audioMatchScore: 7.5,
    nightComfortScore: 8,
    strangerSummary: 'Grounded late-night reel.',
    pictureReview: 'Readable.',
    soundReview: 'Natural.',
    suggestedFix: 'None.',
    reviewerModel: 'gemini-4-hydrogen',
    singleProviderNotice: 'Single provider notice.',
  });
  assert.equal(res.verdict, 'PASS');
  assert.equal(res.failedReasons.length, 0);
});

test('evaluateStrangerCritique forces FAIL when 2-second hook is weak even if avg score is high', () => {
  const res = evaluateStrangerCritique({
    hook2SecScore: 5.5,
    soundOffReadabilityScore: 9,
    voiceAuthenticityScore: 9,
    originalityVsSlopScore: 9,
    audioMatchScore: 9,
    nightComfortScore: 9,
    strangerSummary: 'Weak intro.',
    pictureReview: 'Good.',
    soundReview: 'Good.',
    suggestedFix: 'Start on the conflict line.',
    reviewerModel: 'gemini-4-hydrogen',
    singleProviderNotice: 'Single provider.',
  });
  assert.equal(res.verdict, 'FAIL');
  assert.ok(res.failedReasons.some((r) => r.includes('2-Second Hook')));
});

test('canApproveReel hard-blocks approval on failed critique or cost-stopped runs', () => {
  assert.equal(
    canApproveReel({
      decision: 'made',
      approvalStatus: 'blocked_failed_critique',
      critique: {
        verdict: 'FAIL',
        overallScore: 5,
        hook2SecScore: 4,
        soundOffReadabilityScore: 6,
        voiceAuthenticityScore: 5,
        originalityVsSlopScore: 4,
        audioMatchScore: 5,
        nightComfortScore: 6,
        strangerSummary: 'Weak',
        pictureReview: 'Weak',
        soundReview: 'Weak',
        failedReasons: ['Weak hook'],
        suggestedFix: 'Rewrite',
        reviewerModel: 'gemini-4-hydrogen',
        singleProviderNotice: 'Single provider',
      },
    }).allowed,
    false
  );
  assert.equal(
    canApproveReel({ decision: 'nothing_worth_making', approvalStatus: 'passed_no_reel' }).allowed,
    false
  );
});

test('canApproveReel blocks approval when the coherence lint failed (L1–L6)', () => {
  const passingCritique = {
    verdict: 'PASS' as const,
    overallScore: 8,
    hook2SecScore: 8,
    soundOffReadabilityScore: 8,
    voiceAuthenticityScore: 7,
    originalityVsSlopScore: 7,
    audioMatchScore: 8,
    nightComfortScore: 8,
    strangerSummary: 'Strong',
    pictureReview: 'Strong',
    soundReview: 'Strong',
    failedReasons: [],
    suggestedFix: 'None',
    reviewerModel: 'gemini-4-hydrogen',
    singleProviderNotice: 'Single provider',
  };
  const base = {
    decision: 'made' as const,
    approvalStatus: 'pending_creator_approval' as const,
    critique: passingCritique,
    hookScore: { score: 9, hookAppearsInFirst3Sec: true } as never,
    selectedThumbnailId: 'first_frame' as never,
  };
  // A failed lint blocks even with a passing critique, hook score and thumbnail.
  const blocked = canApproveReel({
    ...base,
    coherenceLint: {
      allPassed: false,
      failedRules: [{ sceneNumber: 1, rule: 'L1' as const, reason: 'Voice line straddles the cut.' }],
      scenes: [],
      checkedAt: new Date().toISOString(),
    },
  });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reason?.includes('Scene 1 L1'));
  // A passed lint does not block.
  assert.equal(
    canApproveReel({
      ...base,
      coherenceLint: { allPassed: true, failedRules: [], scenes: [], checkedAt: new Date().toISOString() },
    }).allowed,
    true
  );
  // Fail closed: a run whose lint never ran is unchecked, not passed.
  const unchecked = canApproveReel(base);
  assert.equal(unchecked.allowed, false);
  assert.match(unchecked.reason ?? '', /lint has not run/);
  // A weak deterministic hook check blocks even with PASS critique + clean lint.
  const weakHook = canApproveReel({
    ...base,
    hookScore: { score: 4.2, hookAppearsInFirst3Sec: false } as never,
    coherenceLint: { allPassed: true, failedRules: [], scenes: [], checkedAt: new Date().toISOString() },
  });
  assert.equal(weakHook.allowed, false);
  assert.match(weakHook.reason ?? '', /Hook check failed/);
});

test('shouldPassToday halts when majority votes pass or strict skeptic vetoes', () => {
  const veto = shouldPassToday(
    [
      { role: 'Audience Strategist', stance: 'make', argument: 'ok', keyRisk: 'none' },
      { role: 'Voice Editor', stance: 'revise', argument: 'tighten', keyRisk: 'none' },
      { role: 'Cold Skeptic', stance: 'pass', argument: 'nothing fresh', keyRisk: 'slop' },
    ],
    true
  );
  assert.equal(veto.passToday, true);
});

test('buildTechnicalChecks flags stock-only risk and honest no-music state', () => {
  const report = buildTechnicalChecks({
    scenes: [
      {
        sceneNumber: 1,
        durationSec: 5,
        visualSourceType: 'ai_generated_reference',
        visualDescription: 'Desk at midnight',
        onScreenCaption: 'phone across the room at 12:30 am.',
        voiceoverLine: 'Put the phone across the room at 12:30 am.',
        soundCue: 'No music',
        safeZoneNote: 'Center safe zone',
      },
    ],
    audioWavBase64: undefined,
    hasLicensedMusic: false,
    usedMaterials: [],
  });
  assert.equal(report.stockOnlyOriginalityRisk, true);
  assert.equal(report.musicState, 'none_text_only');
  assert.equal(report.moments.length, 1);
  assert.equal(report.moments[0].aligned, true);
});

test('runCalibrationYardstick verifies fixed good example passes and fixed bad examples fail', () => {
  const y = runCalibrationYardstick();
  assert.equal(y.allPassed, true);
  assert.equal(y.cases.length, 3);
});

test('canApproveReel blocks on pacing-acceptance FAIL even with PASS critique and clean lint', () => {
  const base = {
    decision: 'made' as const,
    approvalStatus: 'blocked_failed_pacing' as const,
    critique: {
      verdict: 'PASS' as const, overallScore: 8, hook2SecScore: 8,
      soundOffReadabilityScore: 8, voiceAuthenticityScore: 7,
      originalityVsSlopScore: 7, audioMatchScore: 8, nightComfortScore: 8,
      strangerSummary: 'Strong', pictureReview: 'Strong', soundReview: 'Strong',
      failedReasons: [], suggestedFix: 'None', reviewerModel: 'test',
      singleProviderNotice: 'test',
    },
    hookScore: { score: 9, hookAppearsInFirst3Sec: true } as never,
    selectedThumbnailId: 'first_frame' as never,
    coherenceLint: { allPassed: true, failedRules: [], scenes: [], checkedAt: new Date().toISOString() },
  };
  const blocked = canApproveReel({
    ...base,
    pacingAcceptance: {
      passed: false, avgSceneSec: 4.9, totalSec: 19.6, sceneCount: 4,
      toleranceSec: [2.13, 3.55] as [number, number], note: 'FAIL',
      source: 'default_medium_band' as const, citation: 'n=9',
    },
  });
  assert.equal(blocked.allowed, false);
  assert.match(blocked.reason ?? '', /Pacing check failed/);
  const ok = canApproveReel({
    ...base,
    approvalStatus: 'pending_creator_approval' as const,
    pacingAcceptance: {
      passed: true, avgSceneSec: 2.84, totalSec: 22.72, sceneCount: 8,
      toleranceSec: [2.13, 3.55] as [number, number], note: 'PASS',
    },
  });
  assert.equal(ok.allowed, true);
});

import {
  CRITIQUE_CALIBRATION_FIXTURES,
  classifyCritiqueOutcome,
  runCritiqueCalibration,
  unavailableCritique,
} from './critiqueRules';

test('critique calibration fixtures all land on their expected pass/check/blocked outcome', () => {
  const results = runCritiqueCalibration();
  assert.equal(results.length, CRITIQUE_CALIBRATION_FIXTURES.length);
  for (const r of results) {
    assert.equal(r.actual, r.fixture.expected, `${r.fixture.id}: ${r.fixture.why}`);
    assert.equal(r.matched, true, r.fixture.id);
  }
  // The set must actually cover all three outcomes and both boundaries.
  const outcomes = new Set(results.map((r) => r.actual));
  assert.deepEqual([...outcomes].sort(), ['blocked', 'check', 'pass']);
});

test('calibration: check/blocked outcomes still FAIL the approval gate', () => {
  for (const r of runCritiqueCalibration()) {
    if (r.actual === 'pass') assert.equal(r.verdict, 'PASS', r.fixture.id);
    else assert.equal(r.verdict, 'FAIL', r.fixture.id);
  }
});

test('unavailableCritique invents no score and blocks approval', () => {
  const c = unavailableCritique({ reason: 'provider chain exhausted', reviewerModel: 'unavailable' });
  assert.equal(c.verdict, 'FAIL');
  assert.equal(c.overallScore, 0);
  assert.equal(classifyCritiqueOutcome(c), 'blocked');
  assert.ok(c.strangerSummary.includes('No critique score was invented'));
  const gate = canApproveReel({
    decision: 'made',
    approvalStatus: 'blocked_failed_critique',
    critique: c,
    coherenceLint: { allPassed: true, failedRules: [], scenes: [] } as never,
    pacingAcceptance: undefined,
    hookScore: undefined,
    selectedThumbnailId: undefined,
  });
  assert.equal(gate.allowed, false);
});
