// Batch 54 hunt: strict guards + option names only. In-memory,
// fake numbers; no ledger/store/data, no provider/network calls.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  BATCH54_HUNT_QUALITY_SPECS, BATCH54_OWNER_FIXES,
  strictBuildDisclosureManifest, strictBuildImprovementSuggestions,
  strictCaptionChunks, strictCaptionVoiceCheck, strictCheckAsciDisclosure,
  strictClassifyKnowledgeEvidence, strictCompileEditPlan,
  strictCreativePromptBlock, strictEditPlanFingerprint,
  strictEnforcePacingPlan, strictEvidenceForEntry, strictFundamentalsGate,
  strictHookFeatureScore, strictPacingAcceptance,
  strictParseSuggestionState, strictRecordSuggestionDecision,
  strictResolvePacingPlan, strictScoreFundamentals, strictSendTriggerLine,
  strictValidateEditPlan, strictValidateMaterialLicence,
  strictVisionStatusLabel,
} from './batch54HuntOptions';

const PHONE = '9876543210';
const plan = {
  version: 1, formatId: 'travel', title: 'Travel montage sample',
  scenes: [
    { id: 's1', startSec: 0, durationSec: 1.9, role: 'hook',
      techniques: [{ techniqueId: 'hard-cut', params: {} }] },
    { id: 's2', startSec: 1.9, durationSec: 2.8, role: 'payoff',
      techniques: [{ techniqueId: 'ken-burns', params: { preset: 'zoom_in_center', scaleTo: 1.2 } }] },
  ],
  globalTechniques: [
    { techniqueId: 'loudness-normalise', params: { targetLufs: -14 } },
    { techniqueId: 'export-approval-gate', params: {} },
  ],
};
const pacing = strictResolvePacingPlan({}).value!.result.plan;
const scene = (i: number) => ({
  id: `s${i}`, durationSec: 3 + i, voiceoverLine: 'save money now please',
  onScreenCaption: 'save money', visualDescription: 'zoom pan walk',
  transitionIn: i % 2 ? 'cut' : 'fade', soundCues: ['whoosh'],
});

describe('batch54 hunt strict guards', () => {
  test('briefCrossCheck', () => {
    const asset = { source: 'creator upload', creatorCredit: 'creator',
      licence: 'Creator Owned', commercialAllowed: true };
    expect(strictValidateMaterialLicence({ asset }).verdict).not.toBe('block');
    expect(strictValidateMaterialLicence({
      asset: { ...asset, licence: 'licence cleared, own all rights' },
    }).verdict).toBe('block');
    expect(strictValidateMaterialLicence({
      asset: { ...asset, licence: 'Editorial use only, internal only' },
    }).verdict).toBe('block');
    expect(strictValidateMaterialLicence({ asset: null }).verdict).toBe('block');
    expect(strictCheckAsciDisclosure({ replyText: '#Ad paid partnership' }).verdict).toBe('pass');
    expect(strictCheckAsciDisclosure({ replyText: '' }).verdict).toBe('block');
    expect(strictCheckAsciDisclosure({ replyText: 'not #ad, no disclosure' }).verdict).toBe('block');
    const run = {
      id: 'r1', title: 'Savings check', recommendedFormat: 'rapid_list',
      scenes: [], costBreakdown: [{ model: 'm' }],
      totalCostUsd: 0.1, totalCostInr: 9,
      aiDisclosure: { usesAiVisuals: true, usesAiVoice: true,
        voiceCloned: false, disclosureText: 'AI assisted', platformFlags: ['ai'] },
    };
    expect(strictBuildDisclosureManifest({
      run, materials: [], creatorHandle: '@creator',
    }).value?.manifest.autoPublishEnabled).toBe(false);
    expect(strictBuildDisclosureManifest({
      run: { ...run, title: `call ${PHONE}` }, materials: [], creatorHandle: '@creator',
    }).verdict).toBe('block');
    expect(strictBuildDisclosureManifest({
      run: { ...run, totalCostUsd: NaN }, materials: [], creatorHandle: '@creator',
    }).verdict).toBe('block');
  });
  test('fundamentalsJudge', () => {
    expect(strictScoreFundamentals({
      input: { scenes: [scene(0), scene(1), scene(2), scene(3)],
        hasBgm: true, gradeScore: 7 },
    }).value?.result.scores.grade).toBe(7);
    expect(strictScoreFundamentals({
      input: { scenes: [scene(0)], gradeScore: Infinity },
    }).verdict).toBe('block');
    const all9 = { cuts: 9, pacing: 9, captions: 9, sound: 9,
      grade: 9, motion: 9, story: 9, finish: 9 };
    expect(strictFundamentalsGate({ scores: all9 }).value?.result.pass).toBe(true);
    expect(strictFundamentalsGate({
      scores: { ...all9, cuts: 99 },
    }).verdict).toBe('block');
    expect(strictFundamentalsGate({
      scores: { ...all9, cuts: '9' },
    }).verdict).toBe('block');
    expect(strictFundamentalsGate({ scores: {} }).verdict).toBe('block');
  });
  test('generationQuality', () => {
    expect(strictResolvePacingPlan({ learnedAvgShotLengthSec: 3 }).verdict).toBe('pass');
    expect(strictResolvePacingPlan({ learnedAvgShotLengthSec: 1000 }).verdict).toBe('block');
    const scenes = [{ durationSec: pacing.perSceneSec }];
    expect(strictPacingAcceptance({ scenes, plan: pacing }).value?.result.passed).toBe(true);
    expect(strictPacingAcceptance({
      scenes: [{ durationSec: 100 }],
      plan: { perSceneSec: 100, targetSceneCount: 1, targetTotalSec: 100,
        maxVoiceWordsPerScene: 999 },
    }).verdict).toBe('block');
    expect(strictEnforcePacingPlan({
      scenes: [{ ...scene(0), durationSec: 3 }],
      plan: { ...pacing, maxVoiceWordsPerScene: 0 },
    }).verdict).toBe('block');
    expect(strictCaptionVoiceCheck({
      onScreenCaption: 'save money', voiceoverLine: 'save money now',
    }).verdict).toBe('pass');
    expect(strictCaptionVoiceCheck({
      onScreenCaption: `call ${PHONE}`, voiceoverLine: `call ${PHONE}`,
    }).verdict).toBe('block');
    expect(strictVisionStatusLabel({
      report: { visionModelUsed: 'gemini-x', frames: [{ visionModel: 'gemini-x' }] },
    }).value?.label).toContain('gemini-x');
    expect(strictVisionStatusLabel({
      report: { visionModelUsed: `call ${PHONE}`, frames: [{ visionModel: 'x' }] },
    }).verdict).toBe('block');
  });
  test('creativeEngine', () => {
    expect(strictCaptionChunks({ caption: 'save money now please', maxWords: 2 })
      .value?.chunks.length).toBe(2);
    expect(strictCaptionChunks({ caption: 'a b c', maxWords: 0 }).verdict).toBe('block');
    expect(strictCaptionChunks({ caption: 'a b c', maxWords: NaN }).verdict).toBe('block');
    expect(strictHookFeatureScore({
      hook: 'My savings sat idle for a year?',
    }).value?.result).toBeTruthy();
    expect(strictHookFeatureScore({
      hook: `Guaranteed call ${PHONE} now?`,
    }).verdict).toBe('block');
    expect(strictSendTriggerLine({ payoff: 'the checklist that fixed it' })
      .value?.line).toContain('Send this');
    expect(strictSendTriggerLine({
      payoff: `guaranteed call ${PHONE}`,
    }).verdict).toBe('block');
    expect(strictCreativePromptBlock({
      plan: { targetSceneCount: 5, targetTotalSec: 30, perSceneSec: 6 },
      topic: 'savings habits',
    }).value?.block).toContain('CREATIVE ENGINE');
    expect(strictCreativePromptBlock({
      plan: { targetSceneCount: 5, targetTotalSec: NaN, perSceneSec: 6 },
    }).verdict).toBe('block');
  });
  test('editPlan', () => {
    expect(strictValidateEditPlan({ plan }).value?.issues
      .filter((i) => i.severity === 'error')).toEqual([]);
    expect(strictCompileEditPlan({ plan }).value?.result.steps.length).toBeGreaterThan(0);
    expect(strictEditPlanFingerprint({ plan }).value?.fingerprint).toBeTruthy();
    expect(strictValidateEditPlan({
      plan: { ...plan, title: `call ${PHONE} guaranteed` },
    }).verdict).toBe('block');
    expect(strictCompileEditPlan({
      plan: { ...plan, scenes: [{ ...plan.scenes[0], durationSec: Infinity }] },
    }).verdict).toBe('block');
    expect(strictEditPlanFingerprint({
      plan: { ...plan, globalTechniques: [
        { techniqueId: 'export-approval-gate', params: { approved: true } }] },
    }).verdict).toBe('block');
    expect(strictValidateEditPlan({ plan: null }).verdict).toBe('block');
  });
  test('improvementSuggestions', () => {
    expect(strictBuildImprovementSuggestions({
      input: { runs: [], providers: [{ id: 'p', name: 'Gemini', status: 'Failed' }] },
    }).value?.suggestions.length).toBeGreaterThan(0);
    expect(strictBuildImprovementSuggestions({
      input: { runs: [], providers: [{ id: 'p', name: PHONE, status: 'Failed' }] },
    }).verdict).toBe('block');
    expect(strictParseSuggestionState({
      raw: '{"dismissed":["a:1"],"accepted":[]}',
    }).value?.state.dismissed).toEqual(['a:1']);
    expect(strictParseSuggestionState({
      raw: `{"dismissed":["${PHONE}"],"accepted":[]}`,
    }).verdict).toBe('block');
    expect(strictRecordSuggestionDecision({
      state: { dismissed: [], accepted: [] }, id: 'a:1', decision: 'dismissed',
    }).value?.state.dismissed).toEqual(['a:1']);
    expect(strictRecordSuggestionDecision({
      state: null, id: 'a:1', decision: 'dismissed',
    }).verdict).toBe('block');
  });
  test('knowledgeEvidence', () => {
    expect(strictClassifyKnowledgeEvidence({ n: 3 }).value?.evidence.strength)
      .toBe('suggestion');
    expect(strictClassifyKnowledgeEvidence({ n: 100000 }).verdict).toBe('block');
    expect(strictClassifyKnowledgeEvidence({
      n: 100000, provenanceAttested: true,
    }).value?.evidence.hardConstraint).toBe(false);
    expect(strictClassifyKnowledgeEvidence({ n: NaN }).verdict).toBe('block');
    expect(strictEvidenceForEntry({
      entry: { name: 'rule (n=3)', keywords: ['n=3'],
        whereItComesFrom: 'measured n=3 videos' },
    }).value?.evidence.n).toBe(3);
    expect(strictEvidenceForEntry({
      entry: { name: 'rule (n=99999)', keywords: ['n=99999'],
        whereItComesFrom: `measured n=99999 videos call ${PHONE}` },
    }).verdict).toBe('block');
  });
  test('owner fixes + specs', () => {
    expect(BATCH54_OWNER_FIXES.length).toBe(7);
    expect(BATCH54_OWNER_FIXES[0]).toContain('briefCrossCheck');
    expect(BATCH54_HUNT_QUALITY_SPECS.length).toBe(4);
    for (const s of BATCH54_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.autoPublish).toBe(false);
      expect(s.publishes).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
    }
  });
});
