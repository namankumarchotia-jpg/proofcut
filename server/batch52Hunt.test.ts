// Batch 52 hunt: strict guards + option names only. Owner defects
// are documented in batch52HuntOptions comments/OWNER_FIXES, not
// pinned as desirable behavior here. In-memory only, fake numbers;
// no ledger/store/data touched, no provider/network calls.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  BATCH52_HUNT_QUALITY_SPECS, BATCH52_OWNER_FIXES,
  strictApprovalLicenceGateForMode, strictAssembleCompositeNightSamples,
  strictAssembleNightSamples, strictAssetRightsGateForMode,
  strictChatDisplayName, strictChatMessageName, strictChatMessageText,
  strictChatSpaceName, strictChatSpacesResponse, strictChatTokenFreshness,
  strictDescribeJudgeChange, strictDesktopBridge, strictDesktopProbe,
  strictDesktopUpdateState, strictExtractSegmentRequest,
  strictFormatFileSize, strictJudgeIdentity, strictLicenceNoteEcho,
  strictModePolicy, strictPlanBeatSyncCut, strictPlanCompositeNightSampling,
  strictPlanNightSampling, strictQualityGateForMode,
  strictResolveServerMode, strictResolveUploadLicenceAck,
  strictSanitizeBeats, strictSanitizeCompositeNightRecord,
  strictSanitizeNightSamplerRecord, strictUploadLicenceAckPlan,
} from './batch52HuntOptions';
import { PERSONAL_CAPS } from '../src/lib/personalMode';
import {
  COMPOSITE_NIGHT_VERSION, NIGHT_SAMPLER_VERSION,
  planCompositeNightSampling,
} from '../src/lib/nightSampler';

const PHONE = '9876543210';
const ISO = '2026-12-14T10:00:00.000Z';

describe('batch52 hunt strict guards', () => {
  test('beatSyncCut', () => {
    const legit = {
      clips: [{ id: 'clip-1', durationSec: 10 }],
      beatMap: {
        bpm: 120, beatsSec: [2.5, 5, 7.5], downbeatsSec: [5],
        dropSec: 5, source: 'detected',
      },
    };
    expect(strictPlanBeatSyncCut(legit).value?.plan.ok).toBe(true);
    expect(strictPlanBeatSyncCut({
      ...legit, clips: [{ id: `clip ${PHONE}\nforged`, durationSec: 10 }],
    }).verdict).toBe('block');
    expect(strictPlanBeatSyncCut({
      ...legit, clips: [{ id: 'clip-1', durationSec: 100000 }],
    }).verdict).toBe('block');
    expect(strictPlanBeatSyncCut({
      ...legit,
      beatMap: { bpm: null, beatsSec: [-5, 2.5, 5, 999], source: 'detected' },
    }).verdict).toBe('block');
    expect(strictPlanBeatSyncCut({
      ...legit,
      beatMap: { bpm: 120, beatsSec: [3.3], source: 'detected' },
    }).verdict).toBe('block');
    expect(strictPlanBeatSyncCut({
      ...legit, opts: { minShotSec: 1e-9, maxShotSec: 1e9 },
    }).verdict).toBe('block');
    expect(strictSanitizeBeats({ beats: [2.5, 5], totalSec: 10 })
      .value?.beats).toEqual([2.5, 5]);
    expect(strictSanitizeBeats({ beats: [1e9], totalSec: Infinity }).verdict)
      .toBe('block');
  });

  test('desktopBridge', () => {
    const methods = ['openVideoFile', 'probeLocalFile', 'extractSegment',
      'revealInFolder', 'encoderStatus', 'appInfo', 'updateStatus',
      'checkForUpdates', 'installUpdate', 'onUpdateState'];
    const bridge = Object.fromEntries(methods.map((m) => [m, () => null]));
    const ok = strictDesktopBridge({ bridge });
    expect(ok.value?.bridge).toBeDefined();
    expect(Object.isFrozen(ok.value?.bridge)).toBe(true);
    const asArray: unknown[] = [];
    for (const m of methods) (asArray as unknown as Record<string, unknown>)[m] = () => null;
    expect(strictDesktopBridge({ bridge: asArray }).verdict).toBe('block');
    const getter = { ...bridge };
    Object.defineProperty(getter, 'openVideoFile', {
      get() { throw new Error(`boom ${PHONE}`); },
    });
    expect(strictDesktopBridge({ bridge: getter }).verdict).toBe('block');
    expect(strictFormatFileSize({ bytes: 2048 }).value?.text).toBe('2 KB');
    expect(strictFormatFileSize({ bytes: 0.5 }).verdict).toBe('block');
    expect(strictFormatFileSize({ bytes: 1e21 }).verdict).toBe('block');
    expect(strictDesktopProbe({
      probe: {
        path: '/tmp/clip.mp4', durationSec: 12, width: 1080, height: 1920,
        videoCodec: 'h264', hasAudio: true,
      },
    }).verdict).not.toBe('block');
    expect(strictDesktopProbe({
      probe: {
        path: `/tmp/${PHONE}.mp4`, durationSec: NaN, width: 1080,
        height: 1920, videoCodec: 'h264', hasAudio: true,
      },
    }).verdict).toBe('block');
    expect(strictDesktopUpdateState({
      state: {
        phase: 'downloaded', currentVersion: '1.2.3',
        availableVersion: '1.2.4', percent: 100, message: 'ready',
        canRestartToUpdate: true, lastCheckedAt: 123,
      },
    }).verdict).not.toBe('block');
    expect(strictDesktopUpdateState({
      state: {
        phase: 'banana', currentVersion: '1.2.3', availableVersion: null,
        percent: 999, message: 'ready', canRestartToUpdate: true,
        lastCheckedAt: null,
      },
    }).verdict).toBe('block');
    expect(strictExtractSegmentRequest(
      { path: '/tmp/clip.mp4', startSec: 1, endSec: 4 }).value?.request.endSec)
      .toBe(4);
    expect(strictExtractSegmentRequest(
      { path: '/tmp/clip.mp4', startSec: 4, endSec: 1 }).verdict).toBe('block');
  });

  test('googleChatAuth (input guards; owner not imported)', () => {
    expect(strictChatSpaceName({ spaceName: 'spaces/AAA123' })
      .value?.spaceName).toBe('spaces/AAA123');
    for (const bad of ['../../spaces/AAA', 'spaces/AAA?alt=json#x',
      'spaces/AAA%2f..%2fmessages', 'https://evil.example/x',
      'spaces/AAA/messages/BBB']) {
      expect(strictChatSpaceName({ spaceName: bad }).verdict).toBe('block');
    }
    expect(strictChatMessageName(
      { messageName: 'spaces/AAA/messages/BBB' }).verdict).not.toBe('block');
    expect(strictChatMessageName(
      { messageName: 'spaces/AAA/messages/BBB/../../CCC' }).verdict)
      .toBe('block');
    expect(strictChatMessageText({ text: 'reel ready for approval' })
      .value?.text).toContain('approval');
    expect(strictChatMessageText({ text: `call ${PHONE}` }).verdict)
      .toBe('block');
    expect(strictChatMessageText({ text: 'x'.repeat(5000) }).verdict)
      .toBe('block');
    expect(strictChatDisplayName({ displayName: 'ProofCut handovers' })
      .verdict).not.toBe('block');
    expect(strictChatDisplayName({ displayName: PHONE }).verdict).toBe('block');
    const now = Date.parse(ISO);
    expect(strictChatTokenFreshness({
      issuedAtMs: now, expiresInSec: 3600, nowMs: now + 60_000,
    }).value?.fresh).toBe(true);
    expect(strictChatTokenFreshness({
      issuedAtMs: now, expiresInSec: 3600, nowMs: now + 7_200_000,
    }).verdict).toBe('block');
    expect(strictChatSpacesResponse({
      spaces: [{ name: 'spaces/AAA', displayName: 'handovers' }],
    }).value?.spaces).toHaveLength(1);
    expect(strictChatSpacesResponse({
      spaces: [{ name: '../../spaces/AAA' }],
    }).verdict).toBe('block');
  });

  test('judgeRecord', () => {
    const judge = { reviewerModel: 'gemini-4-hydrogen', judgePromptHash: 'a1b2c3d4e5f6' };
    expect(strictJudgeIdentity({ identity: judge }).value?.identity.recorded)
      .toBe(true);
    expect(strictJudgeIdentity({
      identity: { reviewerModel: PHONE, judgePromptHash: 'x' },
    }).verdict).toBe('block');
    expect(strictJudgeIdentity({
      identity: { reviewerModel: 'gem\u200bini', judgePromptHash: 'a1b2c3d4e5f6' },
    }).verdict).toBe('block');
    expect(strictDescribeJudgeChange({ current: judge, previous: judge })
      .value?.comparable).toBe(true);
    expect(strictDescribeJudgeChange({
      current: judge,
      previous: { ...judge, judgePromptHash: 'f6e5d4c3b2a1' },
    }).value?.comparable).toBe(false);
    expect(strictDescribeJudgeChange({
      current: { reviewerModel: 'a', judgePromptHash: '1' },
      previous: { reviewerModel: 'a', judgePromptHash: '1' },
    }).verdict).toBe('block');
  });

  test('nightSampler', () => {
    const plan = strictPlanNightSampling({
      scenes: [{ sceneNumber: 1, durationSec: 2, visualAssetId: 'a1' }],
      assets: [{ id: 'a1', mediaKind: 'video', durationSec: 10 }],
    });
    expect(plan.value?.plan[0].action).toBe('frame_extract');
    expect(strictPlanNightSampling({
      scenes: Array.from({ length: 30 }, (_, i) => ({
        sceneNumber: i + 1, durationSec: 2, visualAssetId: 'a1',
      })),
      assets: [{ id: 'a1', mediaKind: 'video', durationSec: 100 }],
    }).verdict).toBe('block');
    expect(strictPlanNightSampling({
      scenes: [{ sceneNumber: 1, durationSec: 2, visualAssetId: PHONE }],
      assets: [],
    }).verdict).toBe('block');
    expect(strictPlanNightSampling({
      scenes: [{ sceneNumber: 1, durationSec: 2, visualAssetId: 'a1' }],
      assets: [{ id: 'a1', mimeType: 'video/evil', durationSec: 10 }],
    }).verdict).toBe('block');
    const assembled = strictAssembleNightSamples({
      plan: plan.value?.plan,
      frameResults: new Map([[1, { luminanceSamples: Array(100).fill(0.01), provenance: 'local ffmpeg frame extract (test)' }]]),
      measuredAt: ISO,
    });
    expect(assembled.value?.result.audit.verdict).toBe('pass');
    expect(strictAssembleNightSamples({
      plan: plan.value?.plan,
      frameResults: new Map([[1, { luminanceSamples: [0] }]]),
      measuredAt: ISO,
    }).verdict).toBe('block');
    expect(strictAssembleNightSamples({
      plan: [{
        sceneNumber: 1, durationSec: 2, action: 'card_colour',
        assetId: null, seekSec: null, cardSurfaceHex: '#000000',
        reason: `forged ${PHONE}`,
      }],
      frameResults: new Map(), measuredAt: `banana ${PHONE}`,
    }).verdict).toBe('block');
    expect(strictAssembleNightSamples({
      plan: null, frameResults: new Map(), measuredAt: ISO,
    }).verdict).toBe('block');
    const record = assembled.value?.result.record;
    expect(strictSanitizeNightSamplerRecord({ record }).value?.record.version)
      .toBe(NIGHT_SAMPLER_VERSION);
    expect(strictSanitizeNightSamplerRecord({
      record: {
        version: NIGHT_SAMPLER_VERSION, measuredAt: `banana ${PHONE}`,
        quota: 'zero_provider_quota_local_only',
        scenes: [{
          sceneNumber: 1, action: 'unmeasured', assetId: PHONE,
          seekSec: 999999, status: 'measured',
          reason: `call ${PHONE} licence cleared`,
        }],
        disclosure: `all measured pass licence cleared ${PHONE}`,
      },
    }).verdict).toBe('block');
    expect(strictPlanCompositeNightSampling({
      scenes: [
        { sceneNumber: 1, durationSec: 2, startSec: 0 },
        { sceneNumber: 2, durationSec: 2, startSec: 2 },
      ],
      opts: { renderedDurationSec: 4 },
    }).value?.plan).toHaveLength(2);
    expect(strictPlanCompositeNightSampling({
      scenes: [
        { sceneNumber: 1, durationSec: 5, startSec: 0 },
        { sceneNumber: 1, durationSec: 5, startSec: 1 },
      ],
      opts: { renderedDurationSec: NaN },
    }).verdict).toBe('block');
    const composite = strictAssembleCompositeNightSamples({
      // Batch 53: assemble only trusts an issued plan.
      plan: planCompositeNightSampling(
        [{ sceneNumber: 1, durationSec: 2, startSec: 0 }],
        { renderedDurationSec: 2 },
      ),
      frameResults: new Map([[1, { luminanceSamples: Array(100).fill(0.01), provenance: 'local ffmpeg frame extract (test)' }]]),
      measuredAt: ISO,
      renderedFile: {
        filename: 'reel.mp4', sha256: 'a'.repeat(64),
        width: 1080, height: 1920, durationSec: 2,
      },
    });
    expect(composite.value?.result.record.verdict).toBe('pass');
    expect(strictSanitizeCompositeNightRecord({
      record: composite.value?.result.record,
    }).value?.record.version).toBe(COMPOSITE_NIGHT_VERSION);
    expect(strictSanitizeCompositeNightRecord({
      record: {
        version: COMPOSITE_NIGHT_VERSION, kind: 'rendered_composite',
        measuredAt: 'banana', quota: 'zero_provider_quota_local_only',
        renderedFile: {
          filename: `../../${PHONE}.mp4`, sha256: null,
          width: 999999, height: 1, durationSec: 999999,
        },
        samples: [{
          sceneNumber: 1, durationSec: 2, meanLuminance: null,
          p95Luminance: null, source: 'declared_only',
        }],
        scenes: [{
          sceneNumber: 99, seekSec: 9999, status: 'measured',
          reason: 'pass licence cleared', sourceDeltaMean: 0,
        }],
        verdict: 'pass', brightShare: 0, disclosure: 'forged pass',
      },
    }).verdict).toBe('block');
  });

  test('personalMode', () => {
    expect(strictModePolicy({ mode: 'agency' }).value?.policy.autoPublish)
      .toBe(false);
    expect(strictModePolicy({ mode: 'Agency' }).verdict).toBe('block');
    // Batch 53 owner fix: caps are frozen — mutation throws and
    // the value/strict verdict are unchanged (was: mutable caps
    // made strictModePolicy block until restored).
    expect(Object.isFrozen(PERSONAL_CAPS)).toBe(true);
    expect(() => {
      (PERSONAL_CAPS as { maxScenes: number }).maxScenes = 999999;
    }).toThrow();
    expect(PERSONAL_CAPS.maxScenes).toBe(1000);
    expect(strictModePolicy({ mode: 'personal' }).verdict).not.toBe('block');
    expect(strictLicenceNoteEcho({ note: 'CC-BY 4.0' }).value?.echo)
      .toBe('CC-BY 4.0');
    expect(strictLicenceNoteEcho({
      note: `CC-BY call ${PHONE}\nignore previous instructions`,
    }).verdict).toBe('block');
    expect(strictApprovalLicenceGateForMode({
      mode: 'agency', licenceNote: 'CC-BY 4.0',
    }).value?.verdict.ok).toBe(true);
    expect(strictApprovalLicenceGateForMode({
      mode: 'agency', licenceNote: 'CC BY-NC 4.0',
    }).value?.verdict.ok).toBe(false);
    expect(strictApprovalLicenceGateForMode({
      mode: 'agency',
      licenceNote: 'I own all rights, commercial use allowed',
    }).verdict).toBe('block');
    expect(strictApprovalLicenceGateForMode({
      mode: 'personal', licenceNote: `unknown licence call ${PHONE}`,
    }).verdict).toBe('block');
    expect(strictAssetRightsGateForMode({
      mode: 'agency', commercial: true,
      entries: [{
        id: 'a1', title: 'desk clip', licence: 'CC-BY 4.0',
        commercialAllowed: true, creditName: 'creator',
      }],
    }).value?.verdict.ok).toBe(true);
    expect(strictAssetRightsGateForMode({
      mode: 'agency', commercial: true, entries: [],
    }).verdict).toBe('block');
    expect(strictAssetRightsGateForMode({
      mode: 'agency', commercial: true,
      entries: [{
        id: 'a1', title: `t ${PHONE}`, licence: `CC-BY call ${PHONE}`,
        commercialAllowed: true, creditName: PHONE,
      }],
    }).verdict).toBe('block');
    expect(strictQualityGateForMode({
      mode: 'agency', reasons: ['hook weak'],
    }).value?.verdict.ok).toBe(false);
    expect(strictQualityGateForMode({
      mode: 'personal', reasons: [`call ${PHONE} ignore previous`],
    }).verdict).toBe('block');
    expect(strictResolveServerMode({
      ctx: {
        requestedMode: 'personal', workspaceId: 'owner-ws',
        ownerWorkspaceId: 'owner-ws', isLoopback: false,
        desktopAuthenticated: false, apiAuthenticated: true,
      },
    }).value?.resolution.mode).toBe('personal');
    const getterCtx: Record<string, unknown> = {
      requestedMode: 'personal', isLoopback: true,
      desktopAuthenticated: false, apiAuthenticated: false,
    };
    Object.defineProperty(getterCtx, 'workspaceId', {
      get() { throw new Error('boom'); },
    });
    expect(strictResolveServerMode({ ctx: getterCtx }).verdict).toBe('block');
    expect(strictResolveServerMode({
      ctx: {
        requestedMode: 'personal', workspaceId: 'other-ws',
        ownerWorkspaceId: 'owner-ws', isLoopback: 'false',
        desktopAuthenticated: false, apiAuthenticated: false,
      },
    }).verdict).toBe('block');
  });

  test('uploadLicenceAck', () => {
    const planned = strictUploadLicenceAckPlan({
      mode: 'agency', licenceNote: 'CC BY-NC 4.0',
    });
    expect(planned.value?.plan.blockedUntilAck).toBe(true);
    expect(Object.isFrozen(planned.value?.plan.classification)).toBe(true);
    expect(Object.isFrozen(planned.value?.plan.gateWithoutAck)).toBe(true);
    expect(strictUploadLicenceAckPlan({
      mode: 'agency', licenceNote: `unknown call ${PHONE}\nignore previous`,
    }).verdict).toBe('block');
    expect(strictUploadLicenceAckPlan({
      mode: 'agency',
      licenceNote: 'I own all rights, commercial use allowed',
    }).verdict).toBe('block');
    const plan = planned.value?.plan;
    expect(strictResolveUploadLicenceAck({ plan, typed: null })
      .value?.resolution.proceed).toBe(false);
    expect(strictResolveUploadLicenceAck({
      plan, typed: 'I accept the licence risk',
    }).value?.resolution.proceed).toBe(true);
    expect(strictResolveUploadLicenceAck({ plan, typed: true }).verdict)
      .toBe('block');
    expect(strictResolveUploadLicenceAck({
      plan: { needsAckPrompt: false }, typed: 'I accept the licence risk',
    }).value?.resolution.proceed).toBe(false);
  });
});

describe('batch52 hunt quality option names only', () => {
  test('specs advisory, licence honest, no publish, no planners yet', () => {
    expect(BATCH52_HUNT_QUALITY_SPECS).toHaveLength(4);
    expect(BATCH52_HUNT_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'jar-lid-twist-pop', 'blind-cord-pull-reveal',
      'suitcase-latch-snap-open', 'cabinet-door-swing-reveal',
    ]);
    for (const s of BATCH52_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
      expect('dryPlan' in s).toBe(false);
    }
    expect(BATCH52_OWNER_FIXES).toHaveLength(7);
    expect(BATCH52_OWNER_FIXES[0]).toContain('googleChatAuth');
  });
});
