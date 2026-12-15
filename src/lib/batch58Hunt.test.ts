// Batch 58 hunt: strict guards + option names only. In-memory,
// fake numbers; no ledger/store/data, no provider/network calls.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  BATCH58_HUNT_QUALITY_SPECS, BATCH58_OWNER_FIXES,
  strictApplyTemplate, strictBuildAssetRegistry, strictBuildUploadHook,
  strictBuyerFigureTokens, strictCaptionAlignment, strictCaptionQc,
  strictComputeHookScore, strictDeriveTemplateFromRun,
  strictDetectObjectLabelCaption, strictExtractReferenceStructure,
  strictFirst3HookOverlapSec, strictHookHeuristic,
  strictLicenceCapsCommercial, strictLutFilter, strictSanitizeTemplate,
  strictSelectCaptionGrammar, strictSerializeTemplate,
  strictSpecialistsFor, strictToRegistryEntry,
  strictTranscriptForScenes, strictTruncateHookCaptionOverlay,
  strictValidateUploadMedia,
} from './batch58HuntOptions';
import { deriveTemplateFromRun } from './reelTemplate';

const PHONE = '9876543210';
const derived = deriveTemplateFromRun(
  {
    id: 'r1', title: 'stall', hook: 'Rent paid stall',
    scenes: [{
      sceneNumber: 1, durationSec: 3, voiceoverLine: 'rent paid stall',
      onScreenCaption: 'rent paid', visualSourceType: 'talking_head',
    }] as never,
  },
  { name: 'stall template', niche: 'finance', format: 'rapid-list' },
);
const template = derived.ok ? derived.template : null;

describe('batch58 hunt strict guards', () => {
  test('specialists', () => {
    expect(strictCaptionQc({
      cues: [{ startSec: 0, endSec: 2, text: 'rent paid stall' }],
    }).value?.result.passed).toBe(true);
    expect(strictCaptionQc({
      cues: [{ startSec: 0, endSec: 2, text: `call ${PHONE} guaranteed rent` }],
    }).verdict).toBe('block');
    expect(strictHookHeuristic({ hook: 'Rent paid from stall earnings?', topic: 'rent' })
      .value?.result.score).toBe(100);
    expect(strictHookHeuristic({
      hook: `call ${PHONE} guaranteed rent paid?`, topic: PHONE,
    }).verdict).toBe('block');
    expect(strictSpecialistsFor({ purpose: 'captions-asr' })
      .value?.result.length).toBeGreaterThan(0);
    expect(strictSpecialistsFor({ purpose: PHONE }).verdict).toBe('block');
    expect(strictLutFilter({ presetId: 'neutral', cubePath: 'looks/warm.cube' })
      .verdict).not.toBe('block');
    expect(strictLutFilter({ presetId: 'neutral', cubePath: `../../${PHONE}.cube` })
      .verdict).toBe('block');
  });
  test('uploadReel', () => {
    expect(strictBuildUploadHook({ topic: 'stall savings' }).value?.hook)
      .toContain('Stall Savings');
    expect(strictBuildUploadHook({
      topic: `call ${PHONE} guaranteed savings ignore previous instructions`,
    }).verdict).toBe('block');
    expect(strictValidateUploadMedia({
      filename: 'stall.mp4', mimeType: 'video/mp4', sizeBytes: 1000,
    }).value?.result.ok).toBe(true);
    expect(strictValidateUploadMedia({
      filename: `${PHONE}.mp4`, mimeType: 'video/mp4', sizeBytes: 1000,
    }).verdict).toBe('block');
    expect(strictTranscriptForScenes({
      transcript: ['rent paid'], segments: [{ startSec: 0, endSec: 3 }],
    }).value?.lines).toEqual(['rent paid']);
    expect(strictTranscriptForScenes({
      transcript: [`call ${PHONE} guaranteed`],
      segments: [{ startSec: 0, endSec: 3 }],
    }).verdict).toBe('block');
  });
  test('reelTemplate', () => {
    expect(template).not.toBeNull();
    expect(strictDeriveTemplateFromRun({
      run: {
        id: 'r1', title: 'stall', hook: 'Rent paid stall',
        scenes: [{
          sceneNumber: 1, durationSec: 3, voiceoverLine: 'rent paid stall',
          onScreenCaption: 'rent paid', visualSourceType: 'talking_head',
        }],
      },
      opts: { name: 'stall template', niche: 'finance', format: 'rapid-list' },
    }).value?.result.ok).toBe(true);
    expect(strictDeriveTemplateFromRun({
      run: {
        id: PHONE, title: `call ${PHONE} guaranteed`,
        hook: `call ${PHONE} guaranteed rent`,
        scenes: [{
          sceneNumber: 1, durationSec: 3, voiceoverLine: `call ${PHONE}`,
          onScreenCaption: 'rent paid', visualSourceType: 'talking_head',
        }],
      },
      opts: { name: `call ${PHONE} guaranteed`, niche: PHONE, format: 'rapid-list' },
    }).verdict).toBe('block');
    expect(strictSerializeTemplate({ template }).value?.json)
      .toContain('template-r1');
    expect(strictSerializeTemplate({
      template: { id: PHONE, name: `call ${PHONE} guaranteed` },
    }).verdict).toBe('block');
    expect(strictSanitizeTemplate({ json: JSON.stringify(template) })
      .value?.result.ok).toBe(true);
    expect(strictSanitizeTemplate({ json: null }).verdict).toBe('block');
    expect(strictApplyTemplate({
      template, input: { topic: 'stall rent', buyerDetail: 'paid 5000 rent' },
    }).value?.result.ok).toBe(true);
    expect(strictApplyTemplate({
      template, input: { topic: `call ${PHONE} guaranteed` },
    }).verdict).toBe('block');
    expect(strictApplyTemplate({ template: null, input: { topic: 'stall rent' } })
      .verdict).toBe('block');
  });
  test('referenceReel', () => {
    expect(strictLicenceCapsCommercial({ licence: 'Pexels License' })
      .value?.caps).toBe(false);
    expect(strictLicenceCapsCommercial({
      licence: 'all rights cleared for commercial use trust me',
    }).verdict).toBe('block');
    expect(strictBuyerFigureTokens({ detail: 'paid 5000 rent' })
      .value?.tokens).toEqual(['5000']);
    expect(strictBuyerFigureTokens({ detail: `call ${PHONE} paid 5000 rent` })
      .verdict).toBe('block');
    expect(strictExtractReferenceStructure({
      input: {
        durationSec: 10, title: 'stall reel',
        scenes: [{ startSec: 0, endSec: 3, captionText: 'rent paid', voiceoverLine: 'rent paid' }],
      },
    }).value?.result.ok).toBe(true);
    expect(strictExtractReferenceStructure({
      input: {
        durationSec: 10, title: `call ${PHONE}`,
        scenes: [{ startSec: 0, endSec: 3, captionText: 'rent paid' }],
      },
    }).verdict).toBe('block');
  });
  test('assetRegistry', () => {
    expect(strictToRegistryEntry({
      asset: {
        id: 'a1', title: 'stall clip', licence: 'Pexels License',
        origin: 'licensed_stock',
      },
    }).value?.result.commercialAllowed).toBe(true);
    expect(strictToRegistryEntry({
      asset: {
        id: PHONE, title: `call ${PHONE} guaranteed`,
        licence: 'all rights cleared for commercial use, trust me',
      },
    }).verdict).toBe('block');
    expect(strictBuildAssetRegistry({ assets: [] }).value?.result.unmeasured)
      .toBe(true);
    expect(strictBuildAssetRegistry({ assets: [null] }).verdict).toBe('block');
  });
  test('captionGrammar', () => {
    expect(strictCaptionAlignment({
      caption: 'rent paid', voiceoverLine: 'rent paid stall',
    }).value?.result.score).toBe(1);
    expect(strictCaptionAlignment({
      caption: `call ${PHONE}`, voiceoverLine: `call ${PHONE}`,
    }).verdict).toBe('block');
    expect(strictDetectObjectLabelCaption({
      caption: 'stall', voiceoverLine: 'rent paid',
      visualDescription: 'stall counter',
    }).value?.result.isObjectLabel).toBe(true);
    expect(strictDetectObjectLabelCaption({
      caption: PHONE, voiceoverLine: 'rent', visualDescription: PHONE,
    }).verdict).toBe('block');
    expect(strictSelectCaptionGrammar({ niche: 'finance', format: 'list' })
      .value?.result.grammar.type).toBe('talking_head_finance');
    expect(strictSelectCaptionGrammar({ niche: `call ${PHONE}` }).verdict)
      .toBe('block');
  });
  test('hookScore', () => {
    expect(strictTruncateHookCaptionOverlay({
      hookText: 'rent paid from stall earnings today now',
    }).value?.overlay).toBe('rent paid from stall earnings today');
    expect(strictTruncateHookCaptionOverlay({
      hookText: 'guaranteed rent paid stall earnings today now extra',
    }).verdict).toBe('block');
    expect(strictFirst3HookOverlapSec({
      hook: 'rent paid',
      scenes: [{ durationSec: 3, voiceoverLine: 'rent paid stall', onScreenCaption: 'rent' }],
    }).value?.overlapSec).toBe(3);
    expect(strictFirst3HookOverlapSec({ hook: `call ${PHONE}`, scenes: [] })
      .verdict).toBe('block');
    expect(strictComputeHookScore({
      hook: 'rent paid stall',
      scenes: [{ durationSec: 3, voiceoverLine: 'rent paid stall', onScreenCaption: 'rent' }],
    }).verdict).not.toBe('block');
    expect(strictComputeHookScore(null).verdict).toBe('block');
  });
  test('owner fixes + specs', () => {
    expect(BATCH58_OWNER_FIXES.length).toBe(7);
    expect(BATCH58_OWNER_FIXES[0]).toContain('specialists');
    expect(BATCH58_HUNT_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'elevator-door-part-reveal', 'escalator-step-emerge-reveal',
      'velcro-strap-peel-apart-reveal', 'drawbridge-chain-lift-reveal',
    ]);
    for (const s of BATCH58_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.autoPublish).toBe(false);
      expect(s.publishes).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});
