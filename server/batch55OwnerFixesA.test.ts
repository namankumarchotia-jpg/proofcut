// Batch 55 track A — owner fixes for batch54 hunt items 1-3:
// briefCrossCheck, fundamentalsJudge, generationQuality.
// In-memory fakes only; no ledger/store/data, no provider/network
// calls, nothing published, approval gate untouched.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  buildReelDisclosureManifest,
  checkAsciBrandDisclosure,
  evaluateBriefCrossCheck,
  validateMaterialLicence,
} from '../src/lib/briefCrossCheck';
import {
  CORE_DIMENSIONS,
  FUNDAMENTALS_DIMENSIONS,
  fundamentalsGate,
  scoreFundamentals,
} from '../src/lib/fundamentalsJudge';
import {
  checkCaptionVoiceMismatch,
  DEFAULT_PACING_BAND,
  enforcePacingPlan,
  pacingAcceptance,
  PACING_TOTAL_RANGE_SEC,
  planLearnedPacing,
  repairCaptionVoiceScenes,
  repairLintFailuresOnce,
  resolvePacingPlan,
  validatePacingPlan,
  visionStatusLabel,
  VISION_SKIPPED_LABEL,
} from '../src/lib/generationQuality';

const PHONE = '9876543210';
const ZWSP = '\u200b';

const asset = (licence: string, commercialAllowed = true) => ({
  source: 'creator upload',
  creatorCredit: '@creator',
  licence,
  commercialAllowed,
});

const manifestRun = (overrides: Record<string, unknown> = {}) => ({
  id: 'run-1',
  title: 'Savings check',
  recommendedFormat: 'rapid_list',
  scenes: [{ sceneNumber: 1, visualAssetId: 'mat-1' }],
  usedCreatorMaterialIds: ['mat-1'],
  costBreakdown: [{ model: 'gemini-x' }],
  totalCostUsd: 0.1,
  totalCostInr: 9,
  audioTrackNote: 'Voiceover only — no music attached.',
  audioVoiceName: 'Charon',
  keySourceLabel: 'Platform Gemini Key (GEMINI_API_KEY)',
  aiDisclosure: {
    usesAiVisuals: true,
    usesAiVoice: true,
    voiceCloned: false,
    disclosureText: 'AI-assisted visuals and synthetic voice disclosed.',
    platformFlags: ['Instagram: is_ai_generated=true'],
  },
  ...overrides,
});
const manifestMaterial = (overrides: Record<string, unknown> = {}) => ({
  id: 'mat-1',
  title: 'Desk clip',
  kind: 'stock_fallback',
  origin: 'creator_original',
  source: 'creator upload',
  sourcePageUrl: 'https://example.com/clips/desk',
  creatorCredit: '@creator',
  licence: 'Creator Owned — Full Commercial Rights',
  commercialAllowed: true,
  addedAt: '2026-12-05T00:00:00.000Z',
  tags: [],
  ...overrides,
});

describe('batch55 owner 1: briefCrossCheck licence honesty', () => {
  test('restrictive and clearance prose fail commercialAllowed', () => {
    for (const licence of [
      'licence cleared, own all rights',
      'License cleared for commercial use',
      'commercial use allowed',
      'all rights owned by uploader',
      'Editorial use only',
      'Internal only — do not publish',
      'personal use only',
      'Non-Commercial licence',
      `Non${ZWSP}Commercial licence`,
      `non-${ZWSP}commercial`,
      'licence unknown',
      'Unknown — verify rights before commercial use',
      'All rights reserved',
      'ElevenLabs Free Plan',
      'free tier export',
      'CC BY-ND — no derivatives',
    ]) {
      expect(validateMaterialLicence(asset(licence)).valid).toBe(false);
    }
  });

  test('legitimate licences still validate; restrictive storage stays allowed when not commercial', () => {
    for (const licence of [
      'Creator Owned — Full Commercial Rights',
      'Creator-Owned Original',
      'CC0 Public Domain (verified on source page)',
      'CC BY 4.0 — attribution required',
      'Commercial AI-Generated Reference (Must Disclose)',
      'Pexels licence — free to use, attribution appreciated',
    ]) {
      expect(validateMaterialLicence(asset(licence)).valid).toBe(true);
    }
    expect(validateMaterialLicence(asset('Non-Commercial Reference Only', false)).valid).toBe(true);
    expect(validateMaterialLicence(asset('licence unknown', false)).valid).toBe(true);
  });

  test('corrupt/sensitive licence input is invalid, never a throw', () => {
    expect(validateMaterialLicence(null as never).valid).toBe(false);
    expect(validateMaterialLicence(undefined as never).valid).toBe(false);
    expect(validateMaterialLicence(asset('Creator Owned')).valid).toBe(true);
    expect(
      validateMaterialLicence({ ...asset('Creator Owned'), commercialAllowed: 'true' as never }).valid
    ).toBe(false);
    expect(
      validateMaterialLicence({ ...asset('Creator Owned'), source: `call ${PHONE}` }).valid
    ).toBe(false);
    expect(
      validateMaterialLicence({ ...asset('Creator Owned'), licence: 42 as never }).valid
    ).toBe(false);
  });

  test('ASCI disclosure fails empty and negated text, passes real disclosure', () => {
    expect(checkAsciBrandDisclosure('').hasDisclosure).toBe(false);
    expect(checkAsciBrandDisclosure('   ').hasDisclosure).toBe(false);
    expect(checkAsciBrandDisclosure(null as never).hasDisclosure).toBe(false);
    expect(checkAsciBrandDisclosure('not #ad, no disclosure needed').hasDisclosure).toBe(false);
    expect(checkAsciBrandDisclosure('This is not a paid partnership').hasDisclosure).toBe(false);
    expect(checkAsciBrandDisclosure('Sure — paid posts include #Ad disclosure.').hasDisclosure).toBe(true);
    expect(checkAsciBrandDisclosure('#PaidPartnership with the brand').hasDisclosure).toBe(true);
    expect(checkAsciBrandDisclosure('Send the brief and deliverables.').hasDisclosure).toBe(false);
  });

  test('manifest exports clean provenance verbatim and keeps approval gate off', () => {
    const manifest = buildReelDisclosureManifest(
      manifestRun() as never,
      [manifestMaterial()] as never,
      '@creator'
    );
    expect(manifest.manifestWithheld).toBe(false);
    expect(manifest.autoPublishEnabled).toBe(false);
    expect((manifest.aiDisclosure as { voiceCloned: boolean }).voiceCloned).toBe(false);
    const assets = manifest.assetsProvenance as Array<Record<string, unknown>>;
    expect(assets.length).toBe(1);
    expect(assets[0].licence).toBe('Creator Owned — Full Commercial Rights');
    expect(assets[0].commercialAllowed).toBe(true);
    expect(manifest.measuredCostUsd).toBe(0.1);
    expect(manifest.keySourceLabel).toBe('Platform Gemini Key (GEMINI_API_KEY)');
  });

  test('manifest rejects voiceCloned:true and non-finite costs instead of rewriting them', () => {
    const cloned = buildReelDisclosureManifest(
      manifestRun({
        aiDisclosure: {
          usesAiVisuals: true,
          usesAiVoice: true,
          voiceCloned: true,
          disclosureText: 'cloned voice',
          platformFlags: [],
        },
      }) as never,
      [manifestMaterial()] as never,
      '@creator'
    );
    expect(cloned.manifestWithheld).toBe(true);
    expect((cloned.aiDisclosure as { voiceCloned: boolean }).voiceCloned).toBe(true);
    expect(cloned.assetsProvenance).toEqual([]);
    expect(cloned.autoPublishEnabled).toBe(false);

    for (const costs of [
      { totalCostUsd: NaN },
      { totalCostUsd: Infinity },
      { totalCostInr: -1 },
      { totalCostUsd: '0.1' },
    ]) {
      const manifest = buildReelDisclosureManifest(
        manifestRun(costs) as never,
        [manifestMaterial()] as never,
        '@creator'
      );
      expect(manifest.manifestWithheld).toBe(true);
      expect(manifest.measuredCostUsd).toBeNull();
      expect(manifest.measuredCostInr).toBeNull();
    }
    expect(
      buildReelDisclosureManifest(null as never, null as never, null as never).manifestWithheld
    ).toBe(true);
  });

  test('manifest screens sensitive and clearance text in every exported field', () => {
    const manifest = buildReelDisclosureManifest(
      manifestRun({
        title: `call ${PHONE} now`,
        audioVoiceName: PHONE,
        audioTrackNote: 'licence cleared, own all rights',
        aiDisclosure: {
          usesAiVisuals: true,
          usesAiVoice: true,
          voiceCloned: false,
          disclosureText: 'reach me at creator@example.com',
          platformFlags: [`call ${PHONE}`],
        },
      }) as never,
      [
        manifestMaterial({
          title: `clip ${PHONE}`,
          licence: 'licence cleared — own all rights',
          commercialAllowed: true,
        }),
      ] as never,
      PHONE
    );
    const exported = JSON.stringify(manifest);
    expect(exported).not.toContain(PHONE);
    expect(exported).not.toContain('creator@example.com');
    expect(exported).not.toContain('licence cleared');
    expect(exported).not.toContain('own all rights');
    const assets = manifest.assetsProvenance as Array<Record<string, unknown>>;
    // Clearance prose can never ride out as commercial.
    expect(assets[0].commercialAllowed).toBe(false);
  });

  test('manifest exports restrictive licence verbatim but never as commercial', () => {
    const manifest = buildReelDisclosureManifest(
      manifestRun() as never,
      [manifestMaterial({ licence: 'Editorial use only', commercialAllowed: true })] as never,
      '@creator'
    );
    const assets = manifest.assetsProvenance as Array<Record<string, unknown>>;
    expect(assets[0].licence).toBe('Editorial use only');
    expect(assets[0].commercialAllowed).toBe(false);
  });

  test('evaluateBriefCrossCheck is null-safe and does not fabricate a clean pass', () => {
    const report = evaluateBriefCrossCheck(null as never);
    expect(report.totalChecks).toBe(10);
    expect(report.failedCount).toBeGreaterThan(0);
    expect(report.items.find((i) => i.id === 's23-trust')?.status).toBe('FAIL');
  });
});

const scene = (i: number, overrides: Record<string, unknown> = {}) => ({
  sceneNumber: i + 1,
  durationSec: 2 + (i % 3) * 0.7,
  visualSourceType: 'licensed_stock',
  visualDescription: 'person walking, tracking movement',
  onScreenCaption: 'short caption',
  voiceoverLine: 'You are losing money every month',
  soundCue: 'soft whoosh',
  safeZoneNote: '',
  transitionIn: i % 2 ? 'cut' : 'fade',
  ...overrides,
});
const goodScenes = () => [scene(0), scene(1), scene(2), scene(3), scene(4)];
const all9 = {
  cuts: 9, pacing: 9, captions: 9, sound: 9,
  grade: 9, motion: 9, story: 9, finish: 9,
};

describe('batch55 owner 2: fundamentalsJudge honesty', () => {
  test('supplied scores must be exact finite 0-10; forged scores are unmeasured, not clamped', () => {
    for (const forged of [99, Infinity, NaN, '9', true, -1]) {
      const result = scoreFundamentals({
        scenes: goodScenes() as never,
        hasBgm: true,
        gradeScore: forged as never,
        finishScore: forged as never,
        motionScore: forged as never,
      });
      expect(result.scores.grade).toBeNull();
      expect(result.scores.finish).toBeNull();
      expect(result.scores.motion).toBeNull();
      expect(result.unmeasured).toContain('grade');
    }
    const exact = scoreFundamentals({
      scenes: goodScenes() as never,
      gradeScore: 7.55,
      finishScore: 0,
      motionScore: 10,
    });
    expect(exact.scores.grade).toBe(7.55);
    expect(exact.scores.finish).toBe(0);
    expect(exact.scores.motion).toBe(10);
  });

  test('gate never passes on forged 99/Infinity/string scores', () => {
    expect(fundamentalsGate(all9).pass).toBe(true);
    for (const forged of [99, Infinity, NaN, '9', true]) {
      const gate = fundamentalsGate({ ...all9, cuts: forged } as never);
      expect(gate.pass).toBe(false);
      expect(gate.invalidDimensions).toContain('cuts');
      expect(gate.unmeasuredCore).toContain('cuts');
    }
    const nonCore = fundamentalsGate({ ...all9, grade: 99 } as never);
    expect(nonCore.invalidDimensions).toContain('grade');
    expect(nonCore.overall).toBe(9);
  });

  test('overall is not rounded up across the pass line', () => {
    const justUnder = {
      cuts: 5.96, pacing: 5.96, captions: 5.96, sound: 5.96,
      grade: null, motion: 5.96, story: 5.96, finish: null,
    };
    const gate = fundamentalsGate(justUnder as never);
    expect(gate.overall).toBe(5.96);
    expect(gate.pass).toBe(false);
  });

  test('dimensions and core list are frozen', () => {
    expect(Object.isFrozen(FUNDAMENTALS_DIMENSIONS)).toBe(true);
    expect(Object.isFrozen(CORE_DIMENSIONS)).toBe(true);
    expect(FUNDAMENTALS_DIMENSIONS.every((d) => Object.isFrozen(d))).toBe(true);
    expect([...CORE_DIMENSIONS]).toEqual(['cuts', 'pacing', 'captions', 'sound']);
  });

  test('null/corrupt input is unmeasured, never a throw or a pass', () => {
    expect(scoreFundamentals(null as never).unmeasured.length).toBe(8);
    expect(
      scoreFundamentals({ scenes: [null, { durationSec: NaN }] } as never).unmeasured.length
    ).toBe(8);
    const gate = fundamentalsGate(null as never);
    expect(gate.pass).toBe(false);
    expect(gate.overall).toBeNull();
    expect(gate.unmeasuredCore).toEqual(['cuts', 'pacing', 'captions', 'sound']);
    const corruptCoverage = scoreFundamentals({
      scenes: goodScenes() as never,
      captionCoverage: 99 as never,
    });
    expect(corruptCoverage.scores.captions).not.toBeNull();
    expect(corruptCoverage.dimensions.captions.notes.join(' ')).toContain('derived');
  });
});

describe('batch55 owner 3: generationQuality pacing and echo guards', () => {
  const learned = planLearnedPacing(2.8)!;
  const rapidClassic = {
    perSceneSec: 1.5,
    targetSceneCount: 7,
    targetTotalSec: 10.5,
    totalInRange: false,
    maxVoiceWordsPerScene: 7,
    sourceAvgShotLengthSec: 1.5,
  };
  const rapidVerdict = {
    perSceneSec: 3,
    targetSceneCount: 5,
    targetTotalSec: 15,
    totalInRange: false,
    maxVoiceWordsPerScene: 10,
    sourceAvgShotLengthSec: 3,
  };

  test('legitimate learned, default, and rapid-list plans validate and pass acceptance', () => {
    expect(validatePacingPlan(learned).valid).toBe(true);
    expect(validatePacingPlan(resolvePacingPlan({}).plan).valid).toBe(true);
    expect(validatePacingPlan(rapidClassic).valid).toBe(true);
    expect(validatePacingPlan(rapidVerdict).valid).toBe(true);
    expect(
      pacingAcceptance(
        Array.from({ length: 9 }, () => ({ durationSec: 2.8 })),
        learned
      ).passed
    ).toBe(true);
    expect(
      pacingAcceptance(
        Array.from({ length: 7 }, () => ({ durationSec: 1.5 })),
        rapidClassic
      ).passed
    ).toBe(true);
  });

  test('forged pacing plans never pass acceptance', () => {
    const forged = {
      perSceneSec: 100,
      targetSceneCount: 1,
      targetTotalSec: 100,
      totalInRange: false,
      maxVoiceWordsPerScene: 999,
      sourceAvgShotLengthSec: 100,
    };
    expect(validatePacingPlan(forged).valid).toBe(false);
    expect(pacingAcceptance([{ durationSec: 100 }], forged).passed).toBe(false);
    expect(pacingAcceptance([{ durationSec: 2.8 }], null as never).passed).toBe(false);
    expect(pacingAcceptance(null as never, learned).passed).toBe(false);
    expect(pacingAcceptance([{ durationSec: NaN }], learned).passed).toBe(false);
    expect(
      pacingAcceptance([{ durationSec: 2.8 }], { ...learned, targetTotalSec: 999 }).passed
    ).toBe(false);
    expect(
      pacingAcceptance([{ durationSec: 2.8 }], { ...learned, maxVoiceWordsPerScene: 0 }).passed
    ).toBe(false);
  });

  test('enforce rejects a zero voice-word budget instead of hanging, scenes unchanged', () => {
    const scenes = goodScenes();
    const rejected = enforcePacingPlan(scenes as never, {
      ...learned,
      maxVoiceWordsPerScene: 0,
    });
    expect(rejected.scenes.length).toBe(scenes.length);
    expect(rejected.scenes[0].durationSec).toBe(scenes[0].durationSec);
    expect(rejected.repairs.join(' ')).toContain('rejected');
    expect(enforcePacingPlan(null as never, learned).scenes).toEqual([]);
    expect(enforcePacingPlan(scenes as never, null as never).repairs.join(' ')).toContain(
      'rejected'
    );
    const enforced = enforcePacingPlan(scenes as never, learned);
    expect(enforced.scenes.every((s) => s.durationSec === learned.perSceneSec)).toBe(true);
  });

  test('caption/voice issues and repairs never echo phone text', () => {
    const issues = checkCaptionVoiceMismatch(
      `call ${PHONE} right now please`,
      `call ${PHONE} right now please today`
    );
    expect(issues.length).toBeGreaterThan(0);
    expect(JSON.stringify(issues)).not.toContain(PHONE);
    const repaired = repairCaptionVoiceScenes([
      scene(0, {
        onScreenCaption: `call ${PHONE} right now please`,
        voiceoverLine: `call ${PHONE} right now please today`,
      }),
    ] as never);
    expect(JSON.stringify(repaired.repairs)).not.toContain(PHONE);
    expect(JSON.stringify(repaired.flags)).not.toContain(PHONE);
    expect(checkCaptionVoiceMismatch(null as never, null as never)).toEqual([]);
    expect(repairCaptionVoiceScenes(null as never).scenes).toEqual([]);
  });

  test('vision label never echoes phone or clearance model text', () => {
    expect(
      visionStatusLabel({
        visionModelUsed: 'gemini/gemini-3.1-flash-lite',
        frames: [{ visionModel: 'gemini-3.1-flash-lite' }],
      })
    ).toBe('vision: gemini/gemini-3.1-flash-lite');
    for (const forged of [`call ${PHONE}`, PHONE, 'licence cleared model', 'own all rights']) {
      const label = visionStatusLabel({
        visionModelUsed: forged,
        frames: [{ visionModel: 'gemini-x' }],
      });
      expect(label).toBe(VISION_SKIPPED_LABEL);
      expect(label).not.toContain(PHONE);
    }
    expect(visionStatusLabel(null as never)).toBe(VISION_SKIPPED_LABEL);
    expect(
      visionStatusLabel({ visionModelUsed: 'gemini-x', frames: [null] as never })
    ).toBe(VISION_SKIPPED_LABEL);
  });

  test('pacing constants are frozen and lint repair is null-safe', () => {
    expect(Object.isFrozen(PACING_TOTAL_RANGE_SEC)).toBe(true);
    expect([...PACING_TOTAL_RANGE_SEC]).toEqual([20, 30]);
    expect(Object.isFrozen(DEFAULT_PACING_BAND)).toBe(true);
    expect(Object.isFrozen(DEFAULT_PACING_BAND.rangeSec)).toBe(true);
    expect(resolvePacingPlan(null as never).source).toBe('default_medium_band');
    const lint = repairLintFailuresOnce(null as never);
    expect(lint.scenes).toEqual([]);
    expect(lint.unrepaired.length).toBeGreaterThan(0);
  });
});
