// Batch 53 part B — owner fixes for batch52 hunt items 4-7
// (nightSampler / beatSyncCut / desktopBridge / judgeRecord).
// In-memory fakes only; no ledger/store/data, no provider calls.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  assembleCompositeNightSamples, assembleNightSamples,
  COMPOSITE_NIGHT_VERSION, NIGHT_SAMPLER_MAX_SCENES,
  NIGHT_SAMPLER_VERSION, planCompositeNightSampling, planNightSampling,
  sanitizeCompositeNightRecord, sanitizeNightSamplerRecord,
} from './nightSampler';
import {
  planBeatSyncCut, sanitizeBeats, trimBeatMapToTimeline,
} from './beatSyncCut';
import {
  formatFileSize, getDesktopBridge, isDesktopBridge,
  validateDesktopAppInfo, validateDesktopEncoderStatus,
  validateDesktopExtractResult, validateDesktopLocalFile,
  validateDesktopProbe, validateDesktopUpdateState,
} from './desktopBridge';
import {
  describeJudgeChange, JUDGE_UNKNOWN_LABEL, normalizeJudgeIdentity,
} from './judgeRecord';

const PHONE = '9876543210';
const ISO = '2026-12-14T10:00:00.000Z';
const darkSamples = Array(100).fill(0.01);

describe('batch53B nightSampler owner fix (item 4)', () => {
  test('forged/copied/null plans never assemble measured; issued plan does', () => {
    const forged = [{
      sceneNumber: 1, durationSec: 2, action: 'card_colour' as const,
      assetId: null, seekSec: null, cardSurfaceHex: '#000000',
      reason: `forged ${PHONE}`,
    }];
    const forgedResult = assembleNightSamples(forged, new Map(), { measuredAt: ISO });
    expect(forgedResult.measuredScenes).toBe(0);
    expect(forgedResult.audit.verdict).not.toBe('pass');
    expect(forgedResult.disclosure).toContain('not issued');
    expect(forgedResult.disclosure).not.toContain(PHONE);

    const plan = planNightSampling(
      [{ sceneNumber: 1, durationSec: 2, visualIntent: 'textCard' }],
      [], { cardSurfaceHex: '#000000' },
    );
    expect(Object.isFrozen(plan)).toBe(true);
    const copied = assembleNightSamples([...plan], new Map(), { measuredAt: ISO });
    expect(copied.measuredScenes).toBe(0);
    const legit = assembleNightSamples(plan, new Map(), { measuredAt: ISO });
    expect(legit.measuredScenes).toBe(1);
    expect(legit.audit.verdict).toBe('pass');

    const nullPlan = assembleNightSamples(null as never, null as never, null as never);
    expect(nullPlan.measuredScenes).toBe(0);
    expect(nullPlan.audit.verdict).not.toBe('pass');
    expect(planNightSampling(null as never, null as never, null as never)).toEqual([]);
    expect(planCompositeNightSampling(null as never, null as never)).toEqual([]);
  });

  test('minimum 64 frame samples; one sample / small grid unmeasured', () => {
    const plan = planNightSampling(
      [{ sceneNumber: 1, durationSec: 2, visualAssetId: 'a1' }],
      [{ id: 'a1', mediaKind: 'video', durationSec: 10 }],
    );
    expect(plan[0].action).toBe('frame_extract');
    const one = assembleNightSamples(
      plan, new Map([[1, { luminanceSamples: [0] }]]), { measuredAt: ISO });
    expect(one.measuredScenes).toBe(0);
    expect(one.audit.verdict).not.toBe('pass');
    expect(one.disclosure).toContain('64');
    const smallGrid = assembleNightSamples(plan, new Map([[1, {
      grid: { width: 4, height: 4, luminance: Array(16).fill(0.01), provenance: 'fake' },
    }]]), { measuredAt: ISO });
    expect(smallGrid.measuredScenes).toBe(0);
    const enough = assembleNightSamples(
      plan, new Map([[1, { luminanceSamples: darkSamples, provenance: 'local ffmpeg frame extract (test)' }]]), { measuredAt: ISO });
    expect(enough.measuredScenes).toBe(1);
    expect(enough.audit.verdict).toBe('pass');
    const bananaDate = assembleNightSamples(
      plan, new Map([[1, { luminanceSamples: darkSamples, provenance: 'local ffmpeg frame extract (test)' }]]),
      { measuredAt: `banana ${PHONE}` });
    expect(bananaDate.measuredScenes).toBe(0);
    expect(bananaDate.record.measuredAt).toBe('unrecorded');
    expect(sanitizeNightSamplerRecord(bananaDate.record)).toBeNull();
  });

  test('no silent truncate past 24; duplicate scenes/assets degrade', () => {
    const many = planNightSampling(
      Array.from({ length: 30 }, (_, i) => ({
        sceneNumber: i + 1, durationSec: 2, visualAssetId: 'a1',
      })),
      [{ id: 'a1', mediaKind: 'video', durationSec: 100 }],
    );
    // Batch 90: capped before mapping (30 -> 24 items), excess
    // named in the reason and never sampled.
    expect(many).toHaveLength(24);
    expect(many.every((p) => p.action === 'unmeasured')).toBe(true);
    expect(many[23].reason).toContain('30 scenes exceeds');
    expect(many[23].reason).toContain('excess never sampled');
    const manyComposite = planCompositeNightSampling(
      Array.from({ length: 30 }, (_, i) => ({ sceneNumber: i + 1, durationSec: 2 })),
    );
    expect(manyComposite).toHaveLength(24);
    expect(manyComposite.every((p) => p.seekSec === null)).toBe(true);
    expect(NIGHT_SAMPLER_MAX_SCENES).toBe(24);

    const dupScenes = planNightSampling(
      [
        { sceneNumber: 1, durationSec: 2, visualAssetId: 'a1' },
        { sceneNumber: 1, durationSec: 2, visualAssetId: 'a1' },
      ],
      [{ id: 'a1', mediaKind: 'video', durationSec: 10 }],
    );
    expect(dupScenes[0].action).toBe('frame_extract');
    expect(dupScenes[1].action).toBe('unmeasured');
    expect(dupScenes[1].reason).toContain('duplicate scene');

    const dupAssets = planNightSampling(
      [{ sceneNumber: 1, durationSec: 2, visualAssetId: 'a1' }],
      [
        { id: 'a1', mediaKind: 'video', durationSec: 10 },
        { id: 'a1', mediaKind: 'image' },
      ],
    );
    expect(dupAssets[0].action).toBe('unmeasured');
    expect(dupAssets[0].reason).toContain('duplicated');
  });

  test('mime allowlist, asset id validation, no phone echo', () => {
    const evil = planNightSampling(
      [{ sceneNumber: 1, durationSec: 2, visualAssetId: 'a1' }],
      [{ id: 'a1', mimeType: 'video/evil', durationSec: 10 }],
    );
    expect(evil[0].action).toBe('unmeasured');
    expect(evil[0].reason).toContain('allowlist');
    const mismatch = planNightSampling(
      [{ sceneNumber: 1, durationSec: 2, visualAssetId: 'a1' }],
      [{ id: 'a1', mediaKind: 'image', mimeType: 'video/mp4', durationSec: 10 }],
    );
    expect(mismatch[0].action).toBe('unmeasured');
    const byMime = planNightSampling(
      [{ sceneNumber: 1, durationSec: 2, visualAssetId: 'a1' }],
      [{ id: 'a1', mimeType: 'video/mp4', durationSec: 10 }],
    );
    expect(byMime[0].action).toBe('frame_extract');
    const phoneId = planNightSampling(
      [{ sceneNumber: 1, durationSec: 2, visualAssetId: PHONE }],
      [{ id: PHONE, mediaKind: 'video', durationSec: 10 }],
    );
    expect(phoneId[0].action).toBe('unmeasured');
    expect(phoneId[0].assetId).toBeNull();
    expect(phoneId[0].reason).not.toContain(PHONE);
  });

  test('sanitize consistency: measured-on-unmeasured, banana date, phone disclosure drop', () => {
    const plan = planNightSampling(
      [{ sceneNumber: 1, durationSec: 2, visualAssetId: 'a1' }],
      [{ id: 'a1', mediaKind: 'video', durationSec: 10 }],
    );
    const { record } = assembleNightSamples(
      plan, new Map([[1, { luminanceSamples: darkSamples, provenance: 'local ffmpeg frame extract (test)' }]]), { measuredAt: ISO });
    expect(sanitizeNightSamplerRecord(record)?.scenes[0].status).toBe('measured');
    expect(sanitizeNightSamplerRecord({
      version: NIGHT_SAMPLER_VERSION, measuredAt: 'banana',
      quota: 'zero_provider_quota_local_only',
      scenes: [{
        sceneNumber: 1, action: 'unmeasured', assetId: PHONE,
        seekSec: 999999, status: 'measured',
        reason: `call ${PHONE} licence cleared`,
      }],
      disclosure: `all measured pass licence cleared ${PHONE}`,
    })).toBeNull();
    expect(sanitizeNightSamplerRecord({
      ...record,
      scenes: [{ ...record.scenes[0], action: 'unmeasured' }],
    })).toBeNull();
    expect(sanitizeNightSamplerRecord({
      ...record, disclosure: `measured licence cleared ${PHONE}`,
    })).toBeNull();
    const getterRecord: Record<string, unknown> = { ...record };
    Object.defineProperty(getterRecord, 'scenes', {
      get() { throw new Error('boom'); },
    });
    expect(sanitizeNightSamplerRecord(getterRecord)).toBeNull();
    expect(sanitizeNightSamplerRecord(null)).toBeNull();
  });

  test('composite: issued plan, file provenance, sanitize scene/sample agreement', () => {
    const plan = planCompositeNightSampling(
      [{ sceneNumber: 1, durationSec: 2, startSec: 0 }],
      { renderedDurationSec: 2 },
    );
    const renderedFile = {
      filename: 'reel.mp4', sha256: 'a'.repeat(64),
      width: 1080, height: 1920, durationSec: 2,
    };
    const ok = assembleCompositeNightSamples(
      plan, new Map([[1, { luminanceSamples: darkSamples, provenance: 'local ffmpeg frame extract (test)' }]]),
      { measuredAt: ISO, renderedFile });
    expect(ok.record.verdict).toBe('pass');
    expect(sanitizeCompositeNightRecord(ok.record)?.verdict).toBe('pass');

    const forgedPlan = assembleCompositeNightSamples(
      [{ sceneNumber: 1, durationSec: 2, startSec: 0, seekSec: 1, reason: 'forged' }],
      new Map([[1, { luminanceSamples: darkSamples, provenance: 'local ffmpeg frame extract (test)' }]]),
      { measuredAt: ISO, renderedFile });
    expect(forgedPlan.measuredScenes).toBe(0);
    expect(forgedPlan.record.verdict).not.toBe('pass');

    const traversal = assembleCompositeNightSamples(
      plan, new Map([[1, { luminanceSamples: darkSamples, provenance: 'local ffmpeg frame extract (test)' }]]),
      { measuredAt: ISO, renderedFile: { ...renderedFile, filename: `../../${PHONE}.mp4` } });
    expect(traversal.measuredScenes).toBe(0);
    expect(traversal.disclosure).not.toContain(PHONE);

    expect(sanitizeCompositeNightRecord({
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
    })).toBeNull();
    // Measured scene over a declared_only sample drops whole.
    expect(sanitizeCompositeNightRecord({
      ...ok.record,
      samples: [{
        sceneNumber: 1, durationSec: 2, meanLuminance: null,
        p95Luminance: null, cardSurfaceLuminance: null, source: 'declared_only',
      }],
    })).toBeNull();

    const overlap = planCompositeNightSampling(
      [
        { sceneNumber: 1, durationSec: 5, startSec: 0 },
        { sceneNumber: 1, durationSec: 5, startSec: 1 },
      ],
      { renderedDurationSec: Number.NaN },
    );
    expect(overlap.every((p) => p.seekSec === null)).toBe(true);
    const nullOpts = assembleCompositeNightSamples(
      plan, new Map(), null as never);
    expect(nullOpts.measuredScenes).toBe(0);
  });
});

describe('batch53B beatSyncCut owner fix (item 5)', () => {
  const clips = [{ id: 'clip-1', durationSec: 10 }];
  const beatMap = {
    bpm: 120, beatsSec: [2.5, 5, 7.5], downbeatsSec: [5],
    dropSec: 5, source: 'detected' as const,
  };

  test('caps: huge timeline/clips/beats rejected fast, not quadratic', () => {
    expect(planBeatSyncCut(
      [{ id: 'clip-1', durationSec: 100000 }],
      { bpm: 120, beatsSec: [], source: 'declared' },
    ).ok).toBe(false);
    expect(planBeatSyncCut(
      Array.from({ length: 101 }, (_, i) => ({ id: `c${i}`, durationSec: 1 })),
      { bpm: null, beatsSec: [], source: 'none' },
    ).ok).toBe(false);
    expect(planBeatSyncCut(clips, {
      bpm: null,
      beatsSec: Array.from({ length: 10001 }, (_, i) => 0.001 + i * 0.0009),
      source: 'detected',
    }).ok).toBe(false);
    // Bounded worst case still plans quickly (linear placement).
    const started = Date.now();
    const big = planBeatSyncCut(
      Array.from({ length: 100 }, (_, i) => ({ id: `c${i}`, durationSec: 36 })),
      {
        bpm: null,
        beatsSec: Array.from({ length: 10000 }, (_, i) => 0.3599 * (i + 1)),
        source: 'detected',
      },
      { minShotSec: 0.1, maxShotSec: 0.25, hookHoldSec: 0 },
    );
    expect(big.ok).toBe(true);
    expect(Date.now() - started).toBeLessThan(5000);
  });

  test('clip id validation without echo; out-of-timeline beats rejected', () => {
    const phoneClip = planBeatSyncCut(
      [{ id: `clip ${PHONE}\nforged`, durationSec: 10 }], beatMap);
    expect(phoneClip.ok).toBe(false);
    expect(phoneClip.errors.join(' ')).not.toContain(PHONE);
    expect(planBeatSyncCut([{ id: PHONE, durationSec: 10 }], beatMap).ok).toBe(false);
    for (const beatsSec of [[-5, 2.5, 5], [2.5, 5, 999], [0, 2.5, 5], [2.5, 5, 10]]) {
      const plan = planBeatSyncCut(clips, { bpm: null, beatsSec, source: 'detected' });
      expect(plan.ok).toBe(false);
      expect(plan.errors.join(' ')).toContain('outside');
    }
    expect(planBeatSyncCut(clips, {
      ...beatMap, downbeatsSec: [999],
    }).ok).toBe(false);
    // Explicit trim is the caller path for a longer track.
    const trimmed = trimBeatMapToTimeline(
      { bpm: 94, beatsSec: [0, 0.64, 1.28, 99], source: 'detected' }, 6);
    expect(trimmed.beatMap.beatsSec).toEqual([0.64, 1.28]);
    expect(trimmed.trimmedCount).toBe(2);
    expect(trimmed.disclosure).toContain('trimmed');
    expect(planBeatSyncCut(
      [{ id: 'a', durationSec: 6 }], trimmed.beatMap).ok).toBe(true);
  });

  test('one beat + BPM discloses the timestamp and estimated grid', () => {
    const plan = planBeatSyncCut(clips, {
      bpm: 120, beatsSec: [3.3], source: 'detected',
    });
    expect(plan.ok).toBe(true);
    expect(plan.beatEvidence).toBe('bpm_grid_estimated');
    const text = plan.disclosures.join(' ');
    expect(text).toContain('Only one beat timestamp (3.3s)');
    expect(text).not.toContain('No beat timestamps');
    expect(text).toContain('estimated, not measured');
    const noBpm = planBeatSyncCut(clips, {
      bpm: null, beatsSec: [3.3], source: 'detected',
    });
    expect(noBpm.beatEvidence).toBe('none');
    expect(noBpm.cutOnBeatRatio).toBeNull();
    expect(noBpm.disclosures.join(' ')).toContain('Only one beat timestamp');
  });

  test('sane opts and sanitizeBeats finite total', () => {
    for (const opts of [
      { minShotSec: 1e-9 }, { maxShotSec: 1e9 }, { hookHoldSec: 999 },
      { targetDurationSec: 1e9 }, { templateRhythmSec: [1e9] },
      { templateRhythmSec: Array(101).fill(2) },
    ]) {
      expect(planBeatSyncCut(clips, beatMap, opts).ok).toBe(false);
    }
    expect(sanitizeBeats([1e9], Infinity)).toEqual([]);
    expect(sanitizeBeats([2.5], '10' as never)).toEqual([]);
    expect(sanitizeBeats([2.5, 5], 10)).toEqual([2.5, 5]);
    expect(sanitizeBeats(null as never, 10)).toEqual([]);
    const getterClips = [{ durationSec: 10 }] as Record<string, unknown>[];
    Object.defineProperty(getterClips[0], 'id', {
      get() { throw new Error(`boom ${PHONE}`); },
    });
    const hostile = planBeatSyncCut(getterClips as never, beatMap);
    expect(hostile.ok).toBe(false);
    expect(hostile.errors.join(' ')).not.toContain(PHONE);
  });
});

describe('batch53B desktopBridge owner fix (item 6)', () => {
  const methods = ['openVideoFile', 'probeLocalFile', 'extractSegment',
    'revealInFolder', 'encoderStatus', 'appInfo', 'updateStatus',
    'checkForUpdates', 'installUpdate', 'onUpdateState'];
  const bridge = Object.fromEntries(methods.map((m) => [m, () => null]));

  test('plain object, own data-property methods only; frozen snapshot', () => {
    expect(isDesktopBridge(bridge)).toBe(true);
    const asArray: unknown[] = [];
    for (const m of methods) (asArray as unknown as Record<string, unknown>)[m] = () => null;
    expect(isDesktopBridge(asArray)).toBe(false);
    const inherited = Object.create(bridge);
    expect(isDesktopBridge(inherited)).toBe(false);
    const getter = { ...bridge };
    Object.defineProperty(getter, 'openVideoFile', {
      get() { throw new Error(`boom ${PHONE}`); },
    });
    expect(isDesktopBridge(getter)).toBe(false);
    expect(getDesktopBridge({ proofcutDesktop: getter })).toBeNull();
    const snapshot = getDesktopBridge({ proofcutDesktop: bridge });
    expect(snapshot).not.toBe(bridge);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(snapshot?.openVideoFile).toBe(bridge.openVideoFile);
    const winGetter: Record<string, unknown> = {};
    Object.defineProperty(winGetter, 'proofcutDesktop', {
      get() { throw new Error('boom'); },
    });
    expect(getDesktopBridge(winGetter)).toBeNull();
  });

  test('integer bounded formatFileSize', () => {
    expect(formatFileSize(2048)).toBe('2 KB');
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(0.5)).toBe('unknown size');
    expect(formatFileSize(1023.9)).toBe('unknown size');
    expect(formatFileSize(1e21)).toBe('unknown size');
    expect(formatFileSize(-1)).toBe('unknown size');
    expect(formatFileSize(Number.NaN)).toBe('unknown size');
  });

  test('probe/update/encoder/file return shapes validated', () => {
    expect(validateDesktopProbe({
      path: '/tmp/clip.mp4', durationSec: 12, width: 1080, height: 1920,
      videoCodec: 'h264', hasAudio: true,
    })?.videoCodec).toBe('h264');
    expect(validateDesktopProbe({
      path: `/tmp/${PHONE}.mp4`, durationSec: Number.NaN, width: 1080,
      height: 1920, videoCodec: 'h264', hasAudio: true,
    })).toBeNull();
    // Batch 115 (batch114 hunt #4): lastCheckedAt must sit in a
    // plausible clock (2020..now+skew); epoch-era 123 is corrupt,
    // a plausible stamp still validates as before.
    expect(validateDesktopUpdateState({
      phase: 'downloaded', currentVersion: '1.2.3',
      availableVersion: '1.2.4', percent: 100, message: 'ready',
      canRestartToUpdate: true, lastCheckedAt: 123,
    })).toBeNull();
    expect(validateDesktopUpdateState({
      phase: 'downloaded', currentVersion: '1.2.3',
      availableVersion: '1.2.4', percent: 100, message: 'ready',
      canRestartToUpdate: true, lastCheckedAt: Date.UTC(2026, 11, 14),
    })?.phase).toBe('downloaded');
    expect(validateDesktopUpdateState({
      phase: 'banana', currentVersion: '1.2.3', availableVersion: null,
      percent: 999, message: 'ready', canRestartToUpdate: true,
      lastCheckedAt: null,
    })).toBeNull();
    expect(validateDesktopUpdateState({
      phase: 'downloading', currentVersion: '1.2.3',
      availableVersion: '1.2.4', percent: 50, message: 'downloading',
      canRestartToUpdate: true, lastCheckedAt: null,
    })).toBeNull();
    expect(validateDesktopEncoderStatus({
      available: ['h264_nvenc', 'libx264'], selected: 'h264_nvenc',
      hardware: true, label: 'NVIDIA NVENC (GPU)',
    })?.selected).toBe('h264_nvenc');
    expect(validateDesktopEncoderStatus({
      available: [], selected: 'libx264', hardware: true, label: 'forged',
    })).toBeNull();
    expect(validateDesktopLocalFile({
      path: '/tmp/clip.mp4', name: 'clip.mp4', sizeBytes: 2048,
    })?.sizeBytes).toBe(2048);
    expect(validateDesktopLocalFile({
      path: '/tmp/clip.mp4', name: 'clip.mp4', sizeBytes: 0.5,
    })).toBeNull();
    expect(validateDesktopExtractResult({
      outputPath: '/tmp/out.mp4', encoderUsed: 'libx264', hardware: false,
    })?.encoderUsed).toBe('libx264');
    expect(validateDesktopAppInfo({
      version: '1.2.3', platform: 'win32', desktop: true,
    })?.desktop).toBe(true);
    expect(validateDesktopAppInfo({
      version: 'banana', platform: 'win32', desktop: true,
    })).toBeNull();
  });
});

describe('batch53B judgeRecord owner fix (item 7)', () => {
  const judge = { reviewerModel: 'gemini-4-hydrogen', judgePromptHash: 'a1b2c3d4e5f6' };

  test('sane model id and 12/64-hex hash required', () => {
    expect(normalizeJudgeIdentity(judge).recorded).toBe(true);
    // Batch 95 (batch94 hunt #3): a repeated-char 64-hex hash is
    // degenerate/forged, not prompt evidence — no longer records.
    expect(normalizeJudgeIdentity({
      reviewerModel: 'provider/model-1.2:free',
      judgePromptHash: 'a'.repeat(64),
    }).recorded).toBe(false);
    expect(normalizeJudgeIdentity({
      reviewerModel: 'provider/model-1.2:free',
      judgePromptHash: 'a1b2c3d4e5f6'.repeat(5) + 'a1b2',
    }).recorded).toBe(true);
    for (const bad of [
      { reviewerModel: PHONE, judgePromptHash: 'x' },
      { reviewerModel: 'gemini', judgePromptHash: 'x' },
      { reviewerModel: 'gem\u200bini', judgePromptHash: 'a1b2c3d4e5f6' },
      { reviewerModel: 'x'.repeat(1_000_000), judgePromptHash: 'a1b2c3d4e5f6' },
      { reviewerModel: 'gemini', judgePromptHash: 'A1B2C3D4E5F6' },
      { reviewerModel: 'unknown reviewer', judgePromptHash: 'a1b2c3d4e5f6' },
    ]) {
      expect(normalizeJudgeIdentity(bad).recorded).toBe(false);
      expect(describeJudgeChange(bad, bad)).toBe(JUDGE_UNKNOWN_LABEL);
    }
    expect(normalizeJudgeIdentity({
      reviewerModel: PHONE, judgePromptHash: 'a1b2c3d4e5f6',
    }).reviewerModel).toBe('');
    expect(describeJudgeChange(judge, { ...judge })).toBeNull();
    expect(describeJudgeChange(
      judge, { ...judge, judgePromptHash: 'f6e5d4c3b2a1' },
    )).toContain('judge changed');
    expect(describeJudgeChange(
      { reviewerModel: ' gemini ', judgePromptHash: ' a1b2c3d4e5f6 ' },
      { reviewerModel: 'gemini', judgePromptHash: 'a1b2c3d4e5f6' },
    )).toBeNull();
  });

  test('accessor/inherited identity is unrecorded, never a crash', () => {
    const getter: Record<string, unknown> = { judgePromptHash: 'a1b2c3d4e5f6' };
    Object.defineProperty(getter, 'reviewerModel', {
      get() { throw new Error(`boom ${PHONE}`); },
    });
    expect(normalizeJudgeIdentity(getter as never).recorded).toBe(false);
    expect(describeJudgeChange(getter as never, judge)).toBe(JUDGE_UNKNOWN_LABEL);
    expect(normalizeJudgeIdentity(Object.create(judge)).recorded).toBe(false);
    expect(normalizeJudgeIdentity(null).recorded).toBe(false);
    expect(describeJudgeChange(null as never, undefined as never))
      .toBe(JUDGE_UNKNOWN_LABEL);
  });
});
