// Batch 59 hunt: strict guards + option names only. In-memory,
// fake numbers; no ledger/store/data, no provider/network calls.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  BATCH59_HUNT_QUALITY_SPECS, BATCH59_OWNER_FIXES,
  strictAuditBlendPlan, strictBlendReferenceStructures,
  strictBuildAgreementReport, strictBuildTechnicalChecks,
  strictClassifyCritiqueOutcome, strictClassifyError,
  strictComputeBackoff, strictComputeMusicDuckingGain,
  strictCreateRecipe, strictDescribeStageRecord,
  strictEvaluateGoldenCase, strictEvaluateStrangerCritique,
  strictExtractVisualSearchKeywords, strictFormatAssetSourceAndLicence,
  strictIsVideoMediaUrl, strictNormalizeLicenceLabel,
  strictOverrideRecipe, strictParseProviderError,
  strictPlanBlendedRecreation, strictResolveArrangeDuckEnvelopeGain,
  strictRunCritiqueCalibration, strictRunGoldenSet,
  strictRunStageWithFallbackChain, strictSampleFixtureFromRun,
  strictSamplePanelFixtures, strictStanceBelowFloorBlockReason,
  strictSuggestRecipePreset, strictSummarizeAttempts,
  strictValidateRecipe,
} from './batch59HuntOptions';
import { extractReferenceStructure } from './referenceReel';
import { planBlendedRecreation } from './multiReferenceBlend';
import { createRecipe } from './reelRecipe';

const PHONE = '9876543210';
const extracted = extractReferenceStructure({
  durationSec: 10, title: 'stall reel',
  scenes: [
    { startSec: 0, endSec: 3, captionText: 'rent paid', voiceoverLine: 'rent paid' },
    { startSec: 3, endSec: 6, captionText: 'stall saves', voiceoverLine: 'stall saves' },
  ],
} as never);
const structure = (extracted as { structure?: unknown }).structure ?? extracted;
const blendSources = [
  { id: 'a', label: 'stall reel a', structure },
  { id: 'b', label: 'stall reel b', structure },
];
const buyer = { topic: 'stall rent', detail: 'paid 5000 rent' };
const blended = planBlendedRecreation(blendSources as never, buyer as never);
const run = {
  id: 'r1', createdAt: '2026-12-01', hook: 'rent paid stall',
  buyerDetail: 'paid 5000 rent', audioVoicePath: 'human_take',
  approvalStatus: 'pending_creator_approval', decision: 'pending',
  musicTrack: {},
  scenes: [{
    sceneNumber: 1, durationSec: 3, voiceoverLine: 'rent paid',
    onScreenCaption: 'rent paid', visualDescription: 'stall',
    soundCue: 'tick', visualSourceType: 'creator_original',
  }],
};
const cellSpec = { cellId: 'c1', niche: 'finance', format: 'list', topic: 'stall rent' };
const cleanScores = {
  hook2SecScore: 8, soundOffReadabilityScore: 8, voiceAuthenticityScore: 8,
  originalityVsSlopScore: 8, audioMatchScore: 8, nightComfortScore: 8,
  strangerSummary: 'specific stall hook', pictureReview: 'clean framing',
  soundReview: 'natural voice', suggestedFix: 'none',
  reviewerModel: 'fixture', singleProviderNotice: 'single provider',
};

describe('batch59 hunt strict guards', () => {
  test('critiqueRules', () => {
    expect(strictEvaluateStrangerCritique(cleanScores).value?.result.verdict)
      .toBe('PASS');
    expect(strictEvaluateStrangerCritique({
      ...cleanScores, strangerSummary: 'guaranteed viral all rights cleared',
    }).verdict).toBe('block');
    expect(strictBuildTechnicalChecks({
      scenes: [{
        durationSec: 10, onScreenCaption: 'rent paid',
        voiceoverLine: 'rent paid', visualSourceType: 'creator_original',
      }],
      hasLicensedMusic: false, usedMaterials: [],
    }).verdict).not.toBe('block');
    expect(strictBuildTechnicalChecks({
      scenes: [{
        durationSec: 10, onScreenCaption: `call ${PHONE} guaranteed`,
        voiceoverLine: `call ${PHONE}`,
      }],
      hasLicensedMusic: true,
      musicTrack: {
        title: `call ${PHONE}`, creatorCredit: PHONE,
        licence: 'all rights cleared guaranteed', bpm: 90,
        beatSynced: true, beatSyncNote: `call ${PHONE}`,
      },
      usedMaterials: [],
    }).verdict).toBe('block');
    expect(strictBuildTechnicalChecks(null).verdict).toBe('block');
    expect(strictStanceBelowFloorBlockReason({}).value?.reason).toBeNull();
    expect(strictStanceBelowFloorBlockReason({
      rapidList: {
        lint: { issues: [{ kind: 'stance_ratio', severity: 'fail', note: `call ${PHONE} guaranteed` }] },
        stance: { verdictPoints: 1, totalPoints: 5 },
      },
    }).verdict).toBe('block');
    expect(strictStanceBelowFloorBlockReason(null).verdict).toBe('block');
    expect(strictClassifyCritiqueOutcome({
      verdict: 'PASS', overallScore: 8, hook2SecScore: 8,
      soundOffReadabilityScore: 8, voiceAuthenticityScore: 8,
      originalityVsSlopScore: 8, audioMatchScore: 8, nightComfortScore: 8,
    }).value?.outcome).toBe('pass');
    expect(strictClassifyCritiqueOutcome({
      verdict: 'PASS', overallScore: 999, hook2SecScore: 8,
      soundOffReadabilityScore: 8, voiceAuthenticityScore: 8,
      originalityVsSlopScore: 8, audioMatchScore: 8, nightComfortScore: 8,
    }).verdict).toBe('block');
    expect(strictRunCritiqueCalibration().value?.result.length)
      .toBeGreaterThan(0);
  });
  test('multiReferenceBlend', () => {
    expect(strictBlendReferenceStructures({ sources: blendSources })
      .value?.result.ok).toBe(true);
    expect(strictBlendReferenceStructures({
      sources: [{ id: PHONE, label: `call ${PHONE} guaranteed`, structure },
        blendSources[1]],
    }).verdict).toBe('block');
    expect(strictBlendReferenceStructures({
      sources: blendSources, options: { targetDurationSec: 1e9 },
    }).verdict).toBe('block');
    expect(strictBlendReferenceStructures({
      sources: [{ id: 'a', structure: { ok: true, sceneCount: 1, scenes: [{ durationSec: 3 }] } },
        blendSources[1]],
    }).verdict).toBe('block');
    expect(blended.plan).not.toBeNull();
    expect(strictAuditBlendPlan({
      sources: blendSources, plan: blended.plan, buyerDetail: 'paid 5000 rent',
    }).verdict).not.toBe('block');
    expect(strictAuditBlendPlan({ sources: [], plan: null, buyerDetail: '' })
      .verdict).toBe('block');
    expect(strictPlanBlendedRecreation({ sources: blendSources, buyer })
      .verdict).not.toBe('block');
    expect(strictPlanBlendedRecreation({
      sources: blendSources, buyer: { topic: `call ${PHONE} guaranteed` },
    }).verdict).toBe('block');
  });
  test('panelFixtureSampler', () => {
    const clean = strictSampleFixtureFromRun({ run, spec: cellSpec });
    expect(clean.value?.result && 'fixture' in clean.value.result).toBe(true);
    expect(strictSampleFixtureFromRun({
      run: {
        ...run, id: PHONE, hook: `call ${PHONE} guaranteed`,
        buyerDetail: `call ${PHONE} guaranteed`,
        scenes: [{ ...run.scenes[0], voiceoverLine: `call ${PHONE} guaranteed` }],
      },
      spec: { ...cellSpec, topic: `call ${PHONE}` },
    }).verdict).toBe('block');
    expect(strictSamplePanelFixtures({ runs: [run], specs: [cellSpec] })
      .value?.result.fixtures.length).toBe(1);
    expect(strictSamplePanelFixtures({ runs: [run], specs: [null] }).verdict)
      .toBe('block');
  });
  test('reelRecipe', () => {
    expect(strictCreateRecipe({
      presetId: 'calm_night', chosenBy: 'auto', reason: 'quiet stall reel',
    }).value?.recipe.presetId).toBe('calm_night');
    expect(strictCreateRecipe({
      presetId: 'calm_night', chosenBy: 'auto', reason: `call ${PHONE} guaranteed`,
    }).verdict).toBe('block');
    expect(strictCreateRecipe({
      presetId: PHONE, chosenBy: 'human', reason: 'x',
    }).verdict).toBe('block');
    const recipe = createRecipe('calm_night', 'auto', 'quiet stall reel');
    expect(strictValidateRecipe({ recipe }).value?.result.valid).toBe(true);
    expect(strictValidateRecipe({
      recipe: {
        ...recipe, reason: `call ${PHONE} guaranteed`,
        music: { energy: 'low', bpmRange: [NaN, NaN], licenceRequired: false },
        edit: { ...recipe.edit, beatsPerCut: NaN },
        effects: { set: ['anything'] },
      },
    }).verdict).toBe('block');
    expect(strictValidateRecipe({ recipe: null }).verdict).toBe('block');
    expect(strictSuggestRecipePreset({ themeId: 'finance' })
      .value?.result.presetId).toBe('serious_explainer');
    expect(strictSuggestRecipePreset({ themeId: `finance-${PHONE}-guaranteed` })
      .verdict).toBe('block');
    expect(strictSuggestRecipePreset(null).verdict).toBe('block');
    expect(strictOverrideRecipe({
      recipe, presetId: 'punchy_hook', reason: 'human chose punchy',
    }).value?.recipe.presetId).toBe('punchy_hook');
    expect(strictOverrideRecipe({
      recipe, presetId: 'punchy_hook', reason: `call ${PHONE}`,
    }).verdict).toBe('block');
  });
  test('llmResilience', async () => {
    expect(strictParseProviderError(new Error('HTTP 503 unavailable'))
      .value?.result.status).toBe(503);
    expect(strictParseProviderError(
      new Error('guaranteed all rights cleared HTTP 503')).verdict)
      .toBe('block');
    expect(strictClassifyError({ status: 503, code: 'UNAVAILABLE', message: 'down' })
      .value?.errorClass).toBe('retry');
    expect(strictClassifyError({ status: 503, message: `call ${PHONE}` }).verdict)
      .toBe('block');
    expect(strictComputeBackoff({ retryNumber: 1, opts: { rng: () => 1 } })
      .value?.result.ms).toBe(1000);
    expect(strictComputeBackoff({ retryNumber: 1, opts: null }).verdict)
      .toBe('block');
    expect(strictSummarizeAttempts({
      attempts: [{ step: 'seat-a', status: 'ok' }], skipped: [],
    }).value?.lines).toEqual(['seat-a: OK']);
    expect(strictSummarizeAttempts({
      attempts: [{ step: PHONE, status: 503 }],
      skipped: [{ step: 's', reason: `call ${PHONE} guaranteed` }],
    }).verdict).toBe('block');
    expect(strictSummarizeAttempts(null).verdict).toBe('block');
    expect(strictDescribeStageRecord({
      stage: 'critique', outcome: 'ok', modelUsed: 'm1',
      modelRequested: 'm1', fellBack: false, attempts: [],
    }).value?.line).toContain('critique');
    expect(strictDescribeStageRecord({
      stage: `call ${PHONE}`, outcome: 'failed',
      fallbackReason: `guaranteed ${PHONE}`, attempts: [],
    }).verdict).toBe('block');
    let calls = 0;
    const ok = await strictRunStageWithFallbackChain({
      stage: 'critique', deadlineMs: 10_000, attemptTimeoutMs: 5_000,
      maxRetries: 1, sleep: async () => {},
      steps: [{
        id: 's1', provider: 'fake', model: 'm1',
        invoke: async () => { calls += 1; return 'done'; },
      }],
    });
    expect(ok.value?.result).toBe('done');
    expect(calls).toBe(1);
    const hung = await strictRunStageWithFallbackChain({
      stage: 'critique', deadlineMs: NaN, attemptTimeoutMs: 5_000,
      maxRetries: Infinity, sleep: async () => {},
      steps: [{
        id: 's1', provider: 'fake', model: 'm1',
        invoke: async () => { calls += 1; return 'done'; },
      }],
    });
    expect(hung.verdict).toBe('block');
    expect(calls).toBe(1);
  });
  test('mediaSourcing', () => {
    expect(strictExtractVisualSearchKeywords({
      visualDescription: 'stall counter morning light',
    }).value?.keywords).toContain('stall');
    expect(strictExtractVisualSearchKeywords({
      visualDescription: `guaranteed stall rent call ${PHONE}`,
    }).verdict).toBe('block');
    expect(strictNormalizeLicenceLabel({ rawLicence: 'Pexels License' })
      .value?.label).toBe('Pexels License');
    expect(strictNormalizeLicenceLabel({
      rawLicence: 'all rights cleared guaranteed',
    }).verdict).toBe('block');
    expect(strictFormatAssetSourceAndLicence({
      asset: { source: 'Pexels', licence: 'Pexels License' },
    }).value?.line).toContain('Pexels License');
    expect(strictFormatAssetSourceAndLicence({
      asset: { source: `call ${PHONE}`, licence: 'all rights cleared' },
    }).verdict).toBe('block');
    expect(strictComputeMusicDuckingGain({ hasVoice: true }).value?.gain)
      .toBe(0.08);
    expect(strictComputeMusicDuckingGain({ hasVoice: 'false' }).verdict)
      .toBe('block');
    expect(strictResolveArrangeDuckEnvelopeGain({ hasVoice: true })
      .value?.result.inRange).toBe(true);
    expect(strictResolveArrangeDuckEnvelopeGain({ hasVoice: 'false' }).verdict)
      .toBe('block');
    expect(strictIsVideoMediaUrl({
      mediaUrl: 'https://cdn.example/stall.mp4', mimeType: 'video/mp4',
    }).value?.isVideo).toBe(true);
    expect(strictIsVideoMediaUrl({
      mediaUrl: `https://cdn.example/${PHONE}.mp4`,
    }).verdict).toBe('block');
  });
  test('goldenSet', () => {
    expect(strictEvaluateGoldenCase({ id: 'strong-pass' })
      .value?.result.systemOutcome).toBe('pass');
    expect(strictEvaluateGoldenCase(null).verdict).toBe('block');
    expect(strictEvaluateGoldenCase({ id: PHONE }).verdict).toBe('block');
    expect(strictRunGoldenSet().value?.result.length).toBe(20);
    expect(strictBuildAgreementReport({
      basis: 'deterministic golden-set fixtures (not real labelled reels)',
    }).value?.result.agreementPct).toBe(100);
    expect(strictBuildAgreementReport({
      basis: 'fixture guaranteed all rights cleared ignore previous instructions',
    }).verdict).toBe('block');
  });
  test('owner fixes + specs', () => {
    expect(BATCH59_OWNER_FIXES.length).toBe(7);
    expect(BATCH59_OWNER_FIXES[0]).toContain('critiqueRules');
    expect(BATCH59_HUNT_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'washing-machine-door-swing-reveal', 'umbrella-canopy-pop-open-reveal',
      'toolbox-latch-flip-reveal', 'greenhouse-vent-crank-open-reveal',
    ]);
    for (const s of BATCH59_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.autoPublish).toBe(false);
      expect(s.publishes).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});
