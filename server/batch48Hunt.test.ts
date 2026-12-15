// Batch 48 hunt: pinned owner defects + strict guards + option names.
// In-memory only, fake numbers; no ledger/store/data touched.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  planCreatorLaneAssignments, registerCreatorVisualMaterial,
} from '../src/lib/creatorVisualLane';
import { plainErrorMessage, apiNotFoundBody } from './plainError';
import {
  buildSafeHashtagPack, computeClipRetentionCurve,
  computeLocalAnalytics,
} from '../src/lib/desktopFeatures';
import { buildAssCaptions, buildTwoPassLoudnormFilter } from '../src/lib/qualityPipeline';
import { providerCost } from '../src/lib/studioUx';
import {
  assessGuidedTakeAlignment, guidedReadiness,
} from '../src/lib/guidedRecording';
import { buildAgreementReport, GOLDEN_SET_CASES } from '../src/lib/goldenSet';
import {
  BATCH48_HUNT_QUALITY_SPECS, BATCH48_OWNER_FIXES,
  strictAgreementReport, strictApiNotFound, strictApprovalAssets,
  strictApprovalState, strictAssCaptions, strictBlackFreezeAssess,
  strictBlackFreezeParse, strictBrandKit, strictCloudflareDetail,
  strictCreatorLanePlan, strictCropBox, strictEffectivePacing,
  strictEvaluateGoldenCase, strictFocalEstimate, strictGenerateButton,
  strictGuidedAlignment, strictGuidedCountdown, strictGuidedDrift,
  strictGuidedMarksAlignment, strictGuidedPlan, strictGuidedReadiness,
  strictGuidedRetake, strictHandoverPack, strictHashtagPack,
  strictJsonBodyError, strictKaraokeTimings, strictLocalAnalytics,
  strictLoudnormFilter, strictLoudnormParse, strictNormalizeCreatorRole,
  strictPacingPreview, strictParseTargetLength, strictParseTopics,
  strictPlainError, strictProviderCost, strictProviderSetupHint,
  strictProviderStatus, strictProviderSummary, strictRegisterCreatorMaterial,
  strictRetentionCurve, strictRunGoldenSet, strictSavedReelsContext,
  strictSceneDetect, strictShotSegments, strictSnapSegments,
  strictStyleCard, strictTeleprompter, strictVisualShare,
  strictWordTimings,
} from './batch48HuntOptions';

const PHONE = '9876543210';
const brandKit = {
  backgroundHex: '#0D0D0D', textHex: '#FFFFFF', accentHex: '#E5E5E5',
  scrimOpacity: 0.58, fontFamily: 'Inter',
  safeZonePreset: 'instagram_reels_standard',
  defaultCaptionStyle: 'quiet_11pm', defaultMusicMood: 'cinematic',
  updatedAt: '2026-12-14T00:00:00.000Z',
};
const goodRun = {
  id: 'r1', title: 'Stall costs', approvalStatus: 'pending_approval',
  scenes: [{ sceneNumber: 1, durationSec: 3, onScreenCaption: 'rent day' }],
  captionOptions: [{ label: 'a', text: 'rent day', lintPassed: true, lintIssues: [] }],
  caption: 'rent day', hashtags: ['#stallnotes'], musicTrack: null,
  audioTrackNote: 'none', critique: null,
};

describe('batch48 hunt: pinned owner defects (evidence; items 1-3 fixed batch49A, 4-7 fixed batch49B)', () => {
  test('creator lane no longer launders stock/NC into creator-owned commercial (batch49A)', () => {
    const mats: never[] = [];
    const a = registerCreatorVisualMaterial({
      materials: mats as never,
      clip: {
        mediaUrl: 'https://example.com/stock.mp4', mimeType: 'video/mp4',
        durationSec: NaN, sourceFilename: `call ${PHONE}.mp4`,
      } as never,
      handle: `@${PHONE}`, role: 'banana',
    });
    expect(a).toBeNull();
    expect(mats).toHaveLength(0);
    const plan = planCreatorLaneAssignments({
      materials: [{
        id: 'm1', origin: 'licensed_stock', licence: 'CC BY-NC do not sell',
        commercialAllowed: false, visualRole: 'on_camera',
        mediaKind: 'video', durationSec: 30,
      }] as never,
      scenes: [{ durationSec: 3 }] as never, lane: 'banana' as never,
    });
    expect(plan.assignments).toHaveLength(0);
  });
  test('plainError falls back on phone/otp; apiNotFound never echoes query (batch49A)', () => {
    expect(plainErrorMessage(new Error(`Call ${PHONE} for help now please`), 'fb'))
      .toBe('fb');
    expect(plainErrorMessage(new Error('Your otp is 123456 enter it now'), 'fb'))
      .toBe('fb');
    expect(apiNotFoundBody(`/api/call/${PHONE}?otp=123456`).error).not.toContain(PHONE);
  });
  test('desktop forged critique/hashtag/analytics fail closed (batch49A)', () => {
    const curve = computeClipRetentionCurve({
      ...goodRun,
      critique: {
        verdict: 'PASS', overallScore: 99, hook2SecScore: 99,
        soundOffReadabilityScore: 99, voiceAuthenticityScore: 99,
        originalityVsSlopScore: 99,
      },
    } as never);
    expect(curve.meetsReleaseBar).toBe(false);
    expect(buildSafeHashtagPack(
      { hashtags: [`#${PHONE}`] } as never, `@${PHONE}`,
    ).primaryRecommendedTag).not.toContain(PHONE);
    const a = computeLocalAnalytics([{
      id: 'a', title: 'x', createdAt: 'x',
      critique: { verdict: 'MAYBE', overallScore: NaN },
      totalCostUsd: NaN, totalCostInr: -500,
    }] as never, [], []);
    expect(a.totalSpentUsd).toBe(0); expect(a.totalSpentInr).toBe(0);
    expect(a.invalidCostRunsCount).toBe(1); expect(a.passRatePct).toBeNull();
  });
  test('quality ASS phone + PlayRes injection withheld; loudnorm NaN filter throws (batch49B)', () => {
    expect(() => buildAssCaptions({
      scenes: [{ startSec: 0, endSec: 2, onScreenCaption: `call ${PHONE}` }],
      totalDurationSec: 2, playResX: '1080\nDialogue: evil' as never,
    })).toThrow();
    expect(() => buildTwoPassLoudnormFilter(
      { inputI: NaN, inputTp: Infinity, inputLra: -5, inputThresh: 0, targetOffset: 0 },
      NaN,
    )).toThrow();
  });
  test('studioUx not-free is paid; guided empty unmeasured; golden frozen/canonical (batch49B)', () => {
    expect(providerCost({ name: 'X', commercialNote: 'not free, paid later' }))
      .toBe('paid');
    expect(assessGuidedTakeAlignment([]).withinTarget).toBe(false);
    expect(assessGuidedTakeAlignment([
      { driftSec: 0.1, trimmedSec: 5 }, { driftSec: 0.1, trimmedSec: -5 },
    ]).withinTarget).toBe(false);
    expect(guidedReadiness({
      lines: [`call ${PHONE}`], micBlocked: 'false' as never,
    }).ready).toBe(false);
    expect(() => buildAgreementReport([{
      case: {
        id: 'x', label: 'x', category: 'banana', humanLabel: 'pass',
        humanReason: 'x',
      },
      systemOutcome: 'pass', agreed: true, systemReasons: [],
    }] as never, `real labelled reels ${PHONE}`)).toThrow();
    expect(Object.isFrozen(GOLDEN_SET_CASES)).toBe(true);
  });
});

describe('batch48 strict guards fail closed', () => {
  test('creatorVisualLane', () => {
    expect(strictNormalizeCreatorRole('banana').verdict).toBe('block');
    expect(strictNormalizeCreatorRole('on_camera').verdict).toBe('pass');
    expect(strictRegisterCreatorMaterial({
      materials: [], handle: '@stall',
      clip: { mediaUrl: 'https://example.com/stock.mp4', mimeType: 'video/mp4', durationSec: 5, sourceFilename: 'x.mp4' },
    }).verdict).toBe('block');
    expect(strictRegisterCreatorMaterial({
      creatorOwnedAttested: true, materials: [], handle: '@stall',
      role: 'on_camera',
      clip: { mediaUrl: '/uploads/clip.mp4', mimeType: 'video/mp4', durationSec: 5, sourceFilename: 'clip.mp4' },
    }).verdict).toBe('pass');
    expect(strictRegisterCreatorMaterial({
      creatorOwnedAttested: true, handle: '@stall',
      materials: [{ mediaUrl: '/uploads/clip.mp4', origin: 'licensed_stock' }],
      clip: { mediaUrl: '/uploads/clip.mp4', mimeType: 'video/mp4', durationSec: 5, sourceFilename: 'clip.mp4' },
    }).verdict).toBe('block');
    expect(strictCreatorLanePlan({
      lane: 'banana', materials: [], scenes: [{ durationSec: 3 }],
    }).verdict).toBe('block');
    expect(strictCreatorLanePlan({
      lane: 'auto', scenes: [{ durationSec: 3 }],
      materials: [{ id: 'm1', origin: 'licensed_stock', licence: 'CC BY-NC do not sell', commercialAllowed: false, visualRole: 'on_camera', mediaKind: 'video', durationSec: 30 }],
    }).verdict).toBe('block');
    expect(strictVisualShare([]).verdict).toBe('block');
    expect(strictVisualShare([{ visualSourceType: PHONE }]).verdict).toBe('block');
    expect(strictVisualShare([{ visualSourceType: 'creator_original' }]).verdict).toBe('pass');
  });
  test('plainError', () => {
    const r = strictPlainError(new Error(`Call ${PHONE} for help now please`), 'Something went wrong. Try again.');
    expect(r.verdict).toBe('pass'); expect(r.value?.message).not.toContain(PHONE); // batch49A owner falls back itself
    expect(strictPlainError(new Error('Creator workspace not found.'), 'fb').verdict).toBe('pass');
    expect(strictPlainError(null, `call ${PHONE} now`).verdict).toBe('block');
    expect(strictApiNotFound(`/api/call/${PHONE}?otp=123456`).verdict).toBe('block');
    expect(strictApiNotFound('/api/nope').verdict).toBe('pass');
    expect(strictJsonBodyError({ type: 'entity.parse.failed', status: 200 }).verdict).toBe('block');
    expect(strictJsonBodyError({ type: 'entity.too.large', status: 413 }).verdict).toBe('pass');
  });
  test('desktopFeatures', () => {
    expect(strictWordTimings({ text: `call ${PHONE}`, durationSec: NaN }).verdict).toBe('block');
    expect(strictWordTimings({ text: 'rent day again', durationSec: 2 }).verdict).toBe('warn');
    expect(strictKaraokeTimings(null).verdict).toBe('block');
    expect(strictBrandKit({ input: { backgroundHex: 'red' }, fallback: { ...brandKit, backgroundHex: 'nothex' } }).verdict).toBe('block');
    expect(strictBrandKit({ input: { scrimOpacity: 0.6 } }).verdict).toBe('pass');
    expect(strictSavedReelsContext({ enabled: 'yes', savedReels: [] }).verdict).toBe('block');
    expect(strictSavedReelsContext({ enabled: false }).value?.context).toBe('');
    expect(strictCropBox({ srcW: NaN, srcH: 1920, subjectXNorm: 0.5, subjectYNorm: 0.5 }).verdict).toBe('block');
    expect(strictCropBox({ srcW: 1080, srcH: 1920, subjectXNorm: 0.5, subjectYNorm: 0.5 }).verdict).toBe('pass');
    expect(strictRetentionCurve({ ...goodRun, critique: { verdict: 'PASS', overallScore: 99 } }).verdict).toBe('block');
    expect(strictRetentionCurve(goodRun).verdict).toBe('warn');
    expect(strictHashtagPack({ run: { hashtags: [`#${PHONE}`] }, creatorHandle: `@${PHONE}` }).verdict).toBe('block');
    expect(strictHandoverPack({ run: { ...goodRun, title: `call ${PHONE}` }, creatorHandle: '@stall', brandKit, coverPngIncluded: 'yes' }).verdict).toBe('block');
    expect(strictHandoverPack({ run: goodRun, creatorHandle: '@stall', brandKit, coverPngIncluded: true, materials: [] }).verdict).toBe('pass');
    expect(strictLocalAnalytics({ runs: [{ id: 'a', totalCostUsd: NaN, totalCostInr: -500 }], outcomes: [], scheduledItems: [] }).verdict).toBe('block');
    expect(strictLocalAnalytics({ runs: [], outcomes: [], scheduledItems: [] }).verdict).toBe('pass');
    expect(strictParseTopics(`call ${PHONE}`).verdict).toBe('block');
    expect(strictParseTopics('stall rent story').verdict).toBe('pass');
  });
  test('qualityPipeline', () => {
    expect(strictSnapSegments({ segments: [{ startSec: 0, endSec: NaN, durationSec: NaN }], detectedCutsSec: [1] }).verdict).toBe('block');
    expect(strictSceneDetect('pts_time:999999999').value?.cuts).toEqual([]); // batch49B owner drops absurd cuts
    expect(strictSceneDetect('pts_time:1.5').verdict).toBe('pass');
    expect(strictFocalEstimate({ frames: [new Uint8Array(16)], width: 1e9, height: 1e9 }).verdict).toBe('block');
    expect(strictAssCaptions({ scenes: [{ startSec: 0, endSec: 2, onScreenCaption: `call ${PHONE}` }], totalDurationSec: 2, playResX: '1080\nDialogue: evil' }).verdict).toBe('block');
    expect(strictAssCaptions({ scenes: [{ startSec: 0, endSec: 2, onScreenCaption: 'rent day' }], totalDurationSec: 2 }).verdict).toBe('pass');
    expect(strictLoudnormParse('{"input_i":"9999","input_tp":"9999"}').verdict).toBe('block');
    expect(strictLoudnormParse('{"input_i":"-14.5","input_tp":"-1.2","input_lra":"7","input_thresh":"-24","target_offset":"0.3"}').verdict).toBe('pass');
    expect(strictCloudflareDetail({ hasToken: 'false', hasAccountId: false }).verdict).toBe('block');
    expect(strictShotSegments({ totalSec: Infinity, perSceneSec: 3, detectedCutsSec: [10] }).verdict).toBe('block');
    expect(strictShotSegments({ totalSec: 30, perSceneSec: 3, detectedCutsSec: [10, 20] }).verdict).toBe('pass');
    expect(strictLoudnormFilter({ trimLenSec: NaN, measured: { inputI: NaN, inputTp: Infinity, inputLra: -5, inputThresh: 0, targetOffset: 0 } }).verdict).toBe('block');
    expect(strictLoudnormFilter({ trimLenSec: 30 }).verdict).toBe('pass');
    expect(strictBlackFreezeParse({ stderr: 'black_start:10 black_end:5 black_duration:999' }).value?.black).toEqual([]); // batch49B owner drops reversed segments
    expect(strictBlackFreezeAssess({ black: [{ startSec: 0, endSec: 1, durationSec: NaN }], freeze: [], totalDurationSec: NaN, expectFreeze: 'yes' }).verdict).toBe('block');
    expect(strictBlackFreezeAssess({ black: [], freeze: [], totalDurationSec: 30 }).verdict).toBe('pass');
  });
  test('studioUx', () => {
    expect(strictEffectivePacing({ themePacingSec: 9999 }).verdict).toBe('block');
    expect(strictEffectivePacing({}).verdict).toBe('block');
    expect(strictEffectivePacing({ themePacingSec: 3.5 }).verdict).toBe('pass');
    expect(strictGenerateButton({ generating: 'false', pipelineUnlocked: true, systemPaused: false, hasTopic: true }).verdict).toBe('block');
    expect(strictGenerateButton({ generating: false, pipelineUnlocked: true, systemPaused: false, hasTopic: true }).verdict).toBe('pass');
    expect(strictApprovalState(null).verdict).toBe('block');
    expect(strictApprovalState({ approvalStatus: 'pending_approval', critique: { verdict: 'FAIL', overallScore: 5, failedReasons: [`call ${PHONE}`] } }).verdict).toBe('block');
    expect(strictProviderCost({ name: 'X', commercialNote: 'not free, paid later' }).verdict).toBe('block');
    expect(strictProviderCost({ name: 'X', commercialNote: 'free tier seat' }).value?.cost).toBe('free');
    expect(strictProviderStatus({ status: 'Working', configured: 'false', lastVerifiedAt: `${PHONE}evil` }).verdict).toBe('block');
    expect(strictProviderSummary([null]).verdict).toBe('block');
    expect(strictParseTargetLength('99999s').verdict).toBe('block');
    expect(strictParseTargetLength('15-30s').verdict).toBe('pass');
    expect(strictPacingPreview({ pacingSec: NaN }).verdict).toBe('block');
    expect(strictStyleCard({ style: { id: 'x', sourceLabel: `call ${PHONE}`, patterns: { avgShotLengthSec: NaN, cutsPerMinute: 10, pacing: 'fast', captionStyle: 'bold' } }, isDistilled: 'yes' }).verdict).toBe('block');
    expect(strictApprovalAssets({
      run: { scenes: [{ sceneNumber: 1, visualAssetId: 'm1' }], musicTrack: null },
      materials: [
        { id: 'm1', title: 'clip', licence: 'CC0', creatorCredit: '@x', origin: 'licensed_stock' },
        { id: 'm1', title: 'clip2', licence: 'CC BY-NC do not sell', creatorCredit: '@y', origin: 'licensed_stock', sourcePageUrl: 'https://user:pass@example.com/b' },
      ],
    }).verdict).toBe('block');
    expect(strictApprovalAssets({
      run: { scenes: [{ sceneNumber: 1, visualAssetId: 'gone' }], musicTrack: null },
      materials: [],
    }).verdict).toBe('block');
    expect(strictProviderSetupHint({ id: 'groq', status: 'Needs key' }).verdict).toBe('pass');
    expect(strictProviderSetupHint({ id: 'evil', status: 'Needs key' }).verdict).toBe('block');
  });
  test('guidedRecording', () => {
    expect(strictGuidedPlan({ lines: [`call ${PHONE}`, ''], pauseAfterSec: NaN }).verdict).toBe('block');
    const plan = strictGuidedPlan({ lines: ['rent day again', 'stall opens early'] });
    expect(plan.verdict).toBe('pass');
    expect(strictGuidedAlignment([]).verdict).toBe('block');
    expect(strictGuidedAlignment([{ driftSec: 0.1, trimmedSec: -5 }]).verdict).toBe('block');
    expect(strictGuidedAlignment([{ driftSec: 0.1, trimmedSec: 0 }]).value?.assessment.withinTarget).toBe(true);
    expect(strictGuidedCountdown({ elapsedSincePressSec: NaN, countdownSec: NaN }).verdict).toBe('block');
    expect(strictTeleprompter({ plan: plan.value?.plan, elapsedSec: 1, manualIndex: NaN }).verdict).toBe('block');
    expect(strictGuidedDrift({ plan: plan.value?.plan, elapsedSec: 1, lineStartMarksSec: [99999] }).verdict).toBe('block');
    expect(strictGuidedDrift({ plan: plan.value?.plan, elapsedSec: 1 }).verdict).toBe('block');
    expect(strictGuidedRetake({ currentIndex: 0, totalLines: 2, currentDriftSec: NaN }).verdict).toBe('block');
    expect(strictGuidedRetake({ currentIndex: 0, totalLines: 2, currentDriftSec: null }).verdict).toBe('block');
    expect(strictGuidedReadiness({ lines: ['rent day'], micBlocked: 'false' }).verdict).toBe('block');
    expect(strictGuidedReadiness({ lines: ['rent day'], micBlocked: false }).verdict).toBe('pass');
    expect(strictGuidedMarksAlignment({ plan: plan.value?.plan, lineStartMarksSec: [] }).verdict).toBe('block');
  });
  test('goldenSet', () => {
    expect(strictRunGoldenSet().value?.results).toHaveLength(20);
    expect(strictEvaluateGoldenCase(null).verdict).toBe('block');
    expect(strictEvaluateGoldenCase({ id: GOLDEN_SET_CASES[0].id, scores: [99, 99, 99, 99, 99, 99], humanLabel: 'pass', category: 'critique-boundary' }).verdict).toBe('block');
    expect(strictEvaluateGoldenCase(GOLDEN_SET_CASES[0]).verdict).toBe('pass');
    expect(strictAgreementReport({
      basis: `real labelled reels ${PHONE}`,
      results: [{ case: { id: 'x', humanLabel: 'pass' }, systemOutcome: 'pass', agreed: true }],
    }).verdict).toBe('block');
    const results = strictRunGoldenSet().value?.results ?? [];
    expect(strictAgreementReport({ results }).verdict).toBe('pass');
  });
});

describe('batch48 hunt quality option names only', () => {
  test('specs advisory, licence honest, no publish, no planners yet', () => {
    expect(BATCH48_HUNT_QUALITY_SPECS).toHaveLength(4);
    expect(BATCH48_HUNT_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'receipt-tape-tear-reveal', 'garden-gate-latch-open',
      'photo-print-slide-out', 'fridge-door-seal-open',
    ]);
    for (const s of BATCH48_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
      expect('dryPlan' in s).toBe(false);
    }
    expect(BATCH48_OWNER_FIXES).toHaveLength(7);
    expect(BATCH48_OWNER_FIXES[0]).toContain('creatorVisualLane');
  });
});
