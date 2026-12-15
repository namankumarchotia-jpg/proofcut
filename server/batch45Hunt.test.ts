// Batch 45 part C — pinned owner defects + strict guards + quality.
// In-memory only with fake numbers; no real ledger/store/data file
// touched, no provider calls.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  applyBeatSnappedRecut, beatRecutFingerprint, planBeatSnappedRecut,
} from '../src/lib/beatSnappedRecut';
import {
  castConsistencyAudit, complementaryCorrection, estimateCast,
} from '../src/lib/colourCast';
import {
  buildHookCardAssEvents, buildHookCardPlan, decideHookVisualMatch,
  hookStakeFigure, wrapHookLines,
} from '../src/lib/hookVisualMatch';
import {
  auditDuckingEnvelopeForRun, buildDuckingEnvelopeRecord,
  duckingPlanFingerprint, sanitizeDuckingEnvelope,
} from '../src/lib/duckingEnvelope';
import {
  CAPTION_GRAMMARS, auditCaptionGate, captionAlignment, captionNumbers,
  selectCaptionGrammarWithProvenance,
} from '../src/lib/captionGrammar';
import {
  buildThumbnailOptionsBlueprint, computeHookScore, computeRetentionRead,
  first3HookOverlapSec,
} from '../src/lib/hookScore';
import {
  THIRDS_POINTS, focalTargetFrac, frameInFrameLayout, scoreComposition,
  verticalCropWindow,
} from '../src/lib/compositionScore';
import {
  BATCH45_HUNT_QUALITY_SPECS, BATCH45_OWNER_FIXES,
  planBookPageFlipPayoff, planMirrorWipeReveal, planPlantWaterPourCheck,
  planShoeLaceTieCheck, strictBeatRecutApply, strictBeatRecutPlan,
  strictCaptionGate, strictCaptionGrammarSelect, strictCastConsistency,
  strictCastCorrection, strictCompositionScore, strictDuckingEnvelopeAudit,
  strictDuckingEnvelopeBuild, strictFrameInFrameLayout,
  strictHookCardAssEvents, strictHookScore, strictHookVisualDecision,
  strictRetentionRead, strictThumbnailBlueprint, strictVerticalCropWindow,
} from './batch45HuntOptions';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const RECUT_SCENES = [
  { id: 'a', durationSec: 3 }, { id: 'b', durationSec: 3 },
  { id: 'c', durationSec: 3 },
];
const BEATMAP = {
  source: 'detected', bpm: 120, beatsSec: [0, 3, 6], downbeatsSec: [3, 6],
};
const HOOK_SCENE = (o: Record<string, unknown> = {}) => ({
  sceneNumber: 1, durationSec: 3,
  onScreenCaption: 'stall rent 5000 paid',
  voiceoverLine: 'stall rent 5000 paid today', ...o,
});
const DUCK_INPUT = {
  source: 'arranged_envelope', hasBgm: true, hasVoice: true,
  envelopeGain: 0.2, renderGain: 0.5, reelDurationSec: 9,
  voiceWindows: [{ startSec: 0, endSec: 9 }],
  scenes: [{ durationSec: 3 }, { durationSec: 3 }, { durationSec: 3 }],
  licensedMusicAssetId: 'track1', recordedAt: '2026-12-14T00:00:00Z',
};

describe('batch45 hunt: pinned owner defects (evidence)', () => {
  test('beatSnappedRecut forged plan refuses; fingerprint unambiguous; none+bpm no grid (batch46 flip)', () => {
    const plan = planBeatSnappedRecut(RECUT_SCENES, BEATMAP as never);
    expect(plan.applyable).toBe(true);
    const forged = {
      ...plan,
      scenes: plan.scenes.map((sc, i) => ({
        ...sc, proposedDurationSec: [-5, 100, 0.01][i],
      })),
    };
    const applied = applyBeatSnappedRecut(RECUT_SCENES, forged as never,
      { approved: true });
    expect(applied.applied).toBe(false);
    expect(applied.scenes.map((sc) => sc.durationSec)).toEqual([3, 3, 3]);
    expect(beatRecutFingerprint([{ id: 'a:3000|b', durationSec: 3 }]))
      .not.toBe(beatRecutFingerprint(RECUT_SCENES.slice(0, 2)));
    const none = planBeatSnappedRecut(RECUT_SCENES,
      { source: 'none', bpm: 120 } as never);
    expect(none.ok).toBe(false);
    expect(none.evidence).toBe('none');
    const locked = planBeatSnappedRecut(
      [{ ...RECUT_SCENES[0], lockedBoundaryAfter: 'false' },
        ...RECUT_SCENES.slice(1)] as never,
      { source: 'detected', downbeatsSec: [3.2, 6] } as never);
    expect(locked.ok).toBe(false);
  });
  test('colourCast label injection refused; forged direction degrades; threshold bounded (batch46 flip)', () => {
    const cast = estimateCast({ r: 40, g: 60, b: 200 });
    const filter = complementaryCorrection(cast, {
      inputLabel: '0:v];evil[', outputLabel: 'v];drawtext=text=pwned[',
    }).ffmpegFilter;
    expect(filter).toBe('');
    expect(() => complementaryCorrection({
      measured: true, direction: 'banana', strength: 0.5,
      mean: { r: 0, g: 0, b: 1 },
      axes: { blueYellow: 1, greenMagenta: 0, redCyan: 0 },
    } as never)).not.toThrow();
    expect(complementaryCorrection({
      measured: true, direction: 'banana', strength: 0.5,
      mean: { r: 0, g: 0, b: 1 },
      axes: { blueYellow: 1, greenMagenta: 0, redCyan: 0 },
    } as never).ffmpegFilter).toBe('');
    const threshold = castConsistencyAudit(
      [{ r: 200, g: 40, b: 40 }, { r: 40, g: 40, b: 200 }],
      { divergenceThreshold: 1000 });
    expect(threshold.length).toBe(1);
    expect(threshold[0].severity).toBe('block');
    expect(castConsistencyAudit(null as never)[0].severity).toBe('block');
  });
  test('hookVisualMatch exact booleans/relevance; figure + ASS fixed (batch46 flip)', () => {
    expect(decideHookVisualMatch({
      hookText: 'stall rent 5000', premiseAttempted: true,
      scene1: { fallbackRung: 'premise_youtube' },
      premiseVisionVerified: 'false',
    } as never).kind).toBe('hook_card');
    const inf = decideHookVisualMatch({
      hookText: 'stall rent 5000', premiseAttempted: false,
      scene1: { visualSourceType: 'stock', visionRelevance: Infinity },
    });
    expect(inf.kind).toBe('hook_card');
    expect(inf.note).not.toContain('Infinity');
    expect(hookStakeFigure('call 9876543210 now')).toBeNull();
    expect(hookStakeFigure('lost -5000 rupees')).toBe('-5000');
    expect(hookStakeFigure('किराया ५००० रुपये')).toBe('५०००');
    const events = buildHookCardAssEvents({
      plan: buildHookCardPlan('stall rent 5000 paid', 'x'),
      startSec: 0, endSec: 3, width: 1080, height: 1920,
      styleName: 'MainCap\nDialogue: 0,0:00:00.00,0:00:03.00,Evil,,0,0,0,,pwned',
    });
    expect(events).toEqual([]);
    expect(wrapHookLines('stall rent paid', NaN).length).toBeGreaterThan(0);
  });
  test('duckingEnvelope stripped fingerprint unmeasured; garbage build refused (batch46 flip)', () => {
    const rec = buildDuckingEnvelopeRecord(DUCK_INPUT as never)!;
    const stale = auditDuckingEnvelopeForRun({
      scenes: DUCK_INPUT.scenes, licensedMusicAssetId: 'OTHER',
      musicTrack: { volumeRatio: 0.5 }, audioWavBase64: 'x',
      duckingEnvelope: rec,
    } as never);
    expect(stale.verdict).toBe('unmeasured');
    const stripped = auditDuckingEnvelopeForRun({
      scenes: DUCK_INPUT.scenes, licensedMusicAssetId: 'OTHER',
      musicTrack: { volumeRatio: 0.5 }, audioWavBase64: 'x',
      duckingEnvelope: { ...rec, planFingerprint: null },
    } as never);
    expect(stripped.verdict).toBe('unmeasured');
    const garbage = buildDuckingEnvelopeRecord({
      ...DUCK_INPUT, source: 'banana\u202e9876543210',
      recordedAt: 'not-a-date', voiceWindows: [],
    } as never);
    expect(garbage).toBeUndefined();
    const tiny = buildDuckingEnvelopeRecord({
      ...DUCK_INPUT, envelopeGain: 0.00001, renderGain: 0.00001,
      voiceWindows: [{ startSec: 0, endSec: 3 }],
    } as never);
    expect(tiny).toBeUndefined();
    expect(sanitizeDuckingEnvelope(
      { ...rec, planFingerprint: 'x\u202e9876543210' })).toBeUndefined();
    expect(duckingPlanFingerprint({ scenes: [null] } as never)).toBeNull();
    expect(auditDuckingEnvelopeForRun(null as never).verdict).toBe('unmeasured');
  });
  // Batch46 part B flips: owner defects 5-7 fixed at source.
  test('captionGrammar no-duration/forged-grammar/phone/Devanagari fixed at source', () => {
    const grammar = CAPTION_GRAMMARS.talking_head_finance;
    const noDur = auditCaptionGate({
      caption: 'stall rent 5000 paid',
      voiceoverLine: 'stall rent 5000 paid today', grammar,
    });
    expect(noDur.passed).toBe(false);
    expect(noDur.charsPerSec).toBeNull();
    expect(auditCaptionGate({
      caption: 'stall rent 5000 paid today morning counter extra words here',
      voiceoverLine: 'stall rent 5000 paid today morning counter extra words here',
      grammar, durationSec: 10, maxCharsPerLine: Infinity,
    }).passed).toBe(false);
    expect(auditCaptionGate({
      caption: 'notebook pen desk',
      voiceoverLine: 'index fund returns compound yearly',
      grammar: {
        ...grammar, source: 'title_only', minAlignment: 0, maxWords: 99,
        maxCharsPerLine: 999, maxLines: 99, maxCharsPerSec: 9999,
      } as never, durationSec: 3,
    }).passed).toBe(false);
    const phoneGate = auditCaptionGate({
      caption: 'call 9876543210 stall rent',
      voiceoverLine: 'call 9876543210 stall rent today',
      grammar, durationSec: 3,
    });
    expect(phoneGate.passed).toBe(false);
    expect(JSON.stringify(phoneGate)).not.toContain('9876543210');
    expect([...captionNumbers('rent ५०००')]).toEqual([5000]);
    expect(captionAlignment('rent ५००० stall', 'rent 9000 stall').score)
      .toBeLessThan(1);
    expect(selectCaptionGrammarWithProvenance(
      { niche: 'finance', isRapidList: 'false' } as never).grammar.type)
      .toBe('talking_head_finance');
    expect(auditCaptionGate(null as never).passed).toBe(false);
    expect(Object.isFrozen(CAPTION_GRAMMARS)).toBe(true);
  });
  test('hookScore figure mismatch + phone blocked; honest contrast; forged retention unmeasured', () => {
    const mismatch = computeHookScore({
      hook: 'stall rent 5000 paid today',
      scenes: [HOOK_SCENE({
        onScreenCaption: 'stall rent 9999 paid today',
        voiceoverLine: 'stall rent 9999 paid today',
      })] as never,
    });
    expect(mismatch.score).toBeLessThan(9.7);
    expect(mismatch.hookAppearsInFirst3Sec).toBe(false);
    const phone = computeHookScore({
      hook: 'call 9876543210 stall rent',
      scenes: [HOOK_SCENE({
        onScreenCaption: 'call 9876543210 stall rent',
        voiceoverLine: 'call 9876543210 stall rent today',
      })] as never,
    });
    expect(phone.score).toBe(0);
    expect(JSON.stringify(phone)).not.toContain('9876543210');
    const thumbs = buildThumbnailOptionsBlueprint({
      hook: 'stall rent paid',
      scenes: [HOOK_SCENE(), HOOK_SCENE({ sceneNumber: 2 })] as never,
    });
    expect(thumbs[1].reason).toContain('contrast unmeasured');
    expect(thumbs[1].reason).not.toContain('checked for luminance contrast');
    const retention = computeRetentionRead([HOOK_SCENE()] as never,
      { score: 9, hookAppearsInFirst3Sec: true } as never);
    expect(retention.points[0].risk).not.toBe('low');
    expect(first3HookOverlapSec('rent trap',
      [HOOK_SCENE({ onScreenCaption: 'rent rent', voiceoverLine: '' })] as never))
      .toBe(0);
    expect(computeHookScore(null as never).score).toBe(0);
  });
  test('compositionScore band in-frame/clear; frozen points; extreme crop unmeasured; NaN focal', () => {
    const layout = frameInFrameLayout({
      innerWidthFrac: 0.94, innerAspect: 0.2, canvasAspect: 9 / 16,
      position: 'upper',
    });
    expect(layout.captionBand.y + layout.captionBand.h).toBeLessThanOrEqual(1);
    expect(layout.captionBand.y)
      .toBeGreaterThanOrEqual(layout.inner.y + layout.inner.h);
    expect(Object.isFrozen(THIRDS_POINTS)).toBe(true);
    expect(Object.isFrozen(THIRDS_POINTS[0])).toBe(true);
    const crop = verticalCropWindow({
      sourceW: 1000000000, sourceH: 10,
      subjectBox: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, targetAspect: 1000,
    });
    expect(crop.measured).toBe(false);
    expect(crop.fits).toBe(false);
    expect(Number.isNaN(focalTargetFrac({ x: NaN, y: NaN }).x)).toBe(true);
    expect(scoreComposition(null as never).measured).toBe(false);
  });
});

describe('batch45 hunt: strict guards fail closed', () => {
  test('beat guards block forged/colliding/none-bpm, pass clean plan+apply', () => {
    const ok = strictBeatRecutPlan(RECUT_SCENES, BEATMAP);
    expect(ok.verdict).toBe('warn');
    expect(ok.value?.plan.applyable).toBe(true);
    const plan = ok.value!.plan;
    const forged = {
      ...plan,
      scenes: plan.scenes.map((s, i) => ({
        ...s, proposedDurationSec: [-5, 100, 0.01][i],
      })),
    };
    expect(strictBeatRecutApply(RECUT_SCENES, forged, BEATMAP, {}, true).verdict)
      .toBe('block');
    expect(strictBeatRecutApply(RECUT_SCENES, plan, BEATMAP, {}, 'true').verdict)
      .toBe('block');
    const applied = strictBeatRecutApply(RECUT_SCENES, plan, BEATMAP, {}, true);
    expect(applied.value?.result.applied).toBe(true);
    expect(strictBeatRecutPlan([{ id: 'a:3000|b', durationSec: 3 }], BEATMAP).verdict)
      .toBe('block');
    expect(strictBeatRecutPlan(RECUT_SCENES, { source: 'none', bpm: 120 }).verdict)
      .toBe('block');
    expect(strictBeatRecutPlan(
      [{ ...RECUT_SCENES[0], lockedBoundaryAfter: 'false' },
        ...RECUT_SCENES.slice(1)], BEATMAP).verdict).toBe('block');
    expect(strictBeatRecutPlan(null, BEATMAP).verdict).toBe('block');
    expect(strictBeatRecutPlan(RECUT_SCENES, BEATMAP, { hookHoldSec: 0 }).verdict)
      .toBe('block');
  });
  test('colour guards block label injection/ambiguous scale, pass clean', () => {
    const mean = { mean: { r: 40, g: 60, b: 200 }, scale: '0-255' };
    expect(strictCastCorrection({ ...mean, inputLabel: '0:v];evil[' }).verdict)
      .toBe('block');
    expect(strictCastCorrection({ mean: { r: 0.2, g: 0.3, b: 0.8 } }).verdict)
      .toBe('block');
    expect(strictCastCorrection({
      mean: { r: 0.2, g: 0.3, b: 0.8 }, scale: '0-255',
    }).verdict).toBe('block');
    expect(strictCastCorrection({ ...mean, maxOpacity: 0.9 }).verdict).toBe('block');
    const ok = strictCastCorrection(mean);
    expect(ok.verdict).toBe('warn');
    expect(ok.value?.correction.ffmpegFilter).toContain('[0:v]split');
    expect(strictCastConsistency({
      casts: [{ mean: { r: 200, g: 40, b: 40 }, scale: '0-255' },
        { mean: { r: 40, g: 40, b: 200 }, scale: '0-255' }],
      divergenceThreshold: 1000,
    }).verdict).toBe('block');
    expect(strictCastConsistency({ casts: [] }).verdict).toBe('block');
    const calm = strictCastConsistency({
      casts: [{ mean: { r: 120, g: 120, b: 120 }, scale: '0-255' },
        { mean: { r: 122, g: 121, b: 120 }, scale: '0-255' }],
    });
    expect(calm.verdict).toBe('pass');
  });
  test('hook-visual guards block string-verify/Infinity/ASS injection, pass clean', () => {
    expect(strictHookVisualDecision({
      hookText: 'stall rent 5000', premiseAttempted: true,
      scene1: { fallbackRung: 'premise_youtube' },
      premiseVisionVerified: 'false',
    }).verdict).toBe('block');
    expect(strictHookVisualDecision({
      hookText: 'stall rent 5000', premiseAttempted: false,
      scene1: { visualSourceType: 'stock', visionRelevance: Infinity },
    }).verdict).toBe('block');
    expect(strictHookVisualDecision({
      hookText: 'stall rent 5000', premiseAttempted: false,
      scene1: { visualSourceType: 'creator_original' },
    }).verdict).toBe('block');
    expect(strictHookVisualDecision({
      hookText: 'call 9876543210 stall', premiseAttempted: false,
      scene1: { visualSourceType: 'stock', visionRelevance: 0.9 },
    }).verdict).toBe('block');
    const ok = strictHookVisualDecision({
      hookText: 'stall rent 5000', premiseAttempted: false,
      scene1: { visualSourceType: 'creator_original' },
      creatorMaterialDeclared: true,
    });
    expect(ok.verdict).toBe('pass');
    expect(ok.value?.decision.kind).toBe('keep');
    expect(strictHookCardAssEvents({
      hookText: 'stall rent 5000 paid', reason: 'unscored stock',
      startSec: 0, endSec: 3, width: 1080, height: 1920,
      styleName: 'MainCap\nDialogue: evil',
    }).verdict).toBe('block');
    const card = strictHookCardAssEvents({
      hookText: 'stall rent 5000 paid', reason: 'unscored stock',
      startSec: 0, endSec: 3, width: 1080, height: 1920,
    });
    expect(card.verdict).toBe('warn');
    expect(card.value?.events.length).toBeGreaterThan(0);
  });
  test('ducking guards block stripped fingerprint/garbage, pass clean', () => {
    const built = strictDuckingEnvelopeBuild(DUCK_INPUT);
    expect(built.verdict).toBe('warn');
    const rec = built.value!.record;
    const run = {
      scenes: DUCK_INPUT.scenes, licensedMusicAssetId: 'track1',
      musicTrack: { volumeRatio: 0.5 }, audioWavBase64: 'x',
      duckingEnvelope: rec,
    };
    expect(strictDuckingEnvelopeAudit(run).verdict).toBe('pass');
    expect(strictDuckingEnvelopeAudit({
      ...run, licensedMusicAssetId: 'OTHER',
      duckingEnvelope: { ...rec, planFingerprint: null },
    }).verdict).toBe('block');
    expect(strictDuckingEnvelopeAudit(null).verdict).toBe('block');
    expect(strictDuckingEnvelopeBuild({
      ...DUCK_INPUT, source: 'banana\u202e9876543210',
    }).verdict).toBe('block');
    expect(strictDuckingEnvelopeBuild({
      ...DUCK_INPUT, voiceWindows: [],
    }).verdict).toBe('block');
    expect(strictDuckingEnvelopeBuild({
      ...DUCK_INPUT, envelopeGain: 0.00001,
    }).verdict).toBe('block');
  });
  test('caption guards block no-duration/forged/phone/Devanagari, pass clean', () => {
    const grammar = CAPTION_GRAMMARS.talking_head_finance;
    const base = {
      caption: 'stall rent 5000 paid',
      voiceoverLine: 'stall rent 5000 paid today', grammar, durationSec: 3,
    };
    expect(strictCaptionGate(base).verdict).toBe('pass');
    expect(strictCaptionGate({ ...base, durationSec: undefined }).verdict)
      .toBe('block');
    expect(strictCaptionGate({ ...base, maxCharsPerLine: Infinity }).verdict)
      .toBe('block');
    expect(strictCaptionGate({
      ...base, grammar: { ...grammar, minAlignment: 0 },
    }).verdict).toBe('block');
    expect(strictCaptionGate({
      ...base, caption: 'call 9876543210 stall rent',
      voiceoverLine: 'call 9876543210 stall rent today',
    }).verdict).toBe('block');
    expect(strictCaptionGate({
      ...base, caption: 'rent ५००० stall paid',
      voiceoverLine: 'rent 9000 stall paid today',
    }).verdict).toBe('block');
    expect(strictCaptionGate(null).verdict).toBe('block');
    expect(strictCaptionGrammarSelect(
      { niche: 'finance', isRapidList: 'false' }).verdict).toBe('block');
    expect(strictCaptionGrammarSelect({ niche: 'finance' }).verdict).toBe('pass');
  });
  test('hook-score guards block figure mismatch/phone/no-frame, pass clean', () => {
    const clean = { hook: 'stall rent 5000 paid', scenes: [HOOK_SCENE()] };
    const ok = strictHookScore(clean);
    expect(ok.verdict).toBe('warn');
    expect(ok.value?.score.hookAppearsInFirst3Sec).toBe(true);
    expect(strictHookScore({
      hook: 'stall rent 5000 paid today',
      scenes: [HOOK_SCENE({
        onScreenCaption: 'stall rent 9999 paid today',
        voiceoverLine: 'stall rent 9999 paid today',
      })],
    }).verdict).toBe('block');
    expect(strictHookScore({
      hook: 'call 9876543210 stall rent',
      scenes: [HOOK_SCENE({
        onScreenCaption: 'call 9876543210 stall rent',
      })],
    }).verdict).toBe('block');
    expect(strictHookScore(null).verdict).toBe('block');
    expect(strictThumbnailBlueprint({
      hook: 'stall rent 5000 paid',
      scenes: [HOOK_SCENE(), HOOK_SCENE({ sceneNumber: 2 })],
    }).verdict).toBe('block');
    const thumbs = strictThumbnailBlueprint({
      ...clean,
      scenes: [HOOK_SCENE(), HOOK_SCENE({ sceneNumber: 2 })],
      eyesAndEars: {
        frames: [{
          timestampSec: 1, visionModel: 'fake-vision', thumbnailScore: 8,
          onScreenText: 'stall rent 5000 paid', action: 'stall counter',
        }],
        transcriptLines: [],
      },
    });
    expect(thumbs.verdict).toBe('warn');
    expect(thumbs.value?.options).toHaveLength(3);
    expect(strictRetentionRead([HOOK_SCENE()], null).verdict).toBe('block');
    expect(strictRetentionRead([HOOK_SCENE()],
      { hook: 'stall rent 5000 paid' }).verdict).toBe('warn');
  });
  test('composition guards block garbage/extreme, pass clean and shrunk tall layout', () => {
    const ok = strictCompositionScore({
      subjectBox: { x: 0.23, y: 0.23, w: 0.2, h: 0.2 }, canvasAspect: 0.5625,
    });
    expect(ok.verdict).toBe('warn');
    expect(ok.value?.score.measured).toBe(true);
    expect(strictCompositionScore(null).verdict).toBe('block');
    // Tall inner shrinks at source (batch46) so the band is in-frame.
    expect(strictFrameInFrameLayout({
      innerWidthFrac: 0.94, innerAspect: 0.2, canvasAspect: 9 / 16,
      position: 'upper',
    }).verdict).toBe('pass');
    expect(strictFrameInFrameLayout({ position: 'banana' }).verdict).toBe('block');
    expect(strictFrameInFrameLayout({}).verdict).toBe('pass');
    expect(strictVerticalCropWindow({
      sourceW: 1000000000, sourceH: 10,
      subjectBox: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, targetAspect: 1000,
    }).verdict).toBe('block');
    const crop = strictVerticalCropWindow({
      sourceW: 1920, sourceH: 1080,
      subjectBox: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 },
    });
    expect(crop.verdict).toBe('pass');
    expect(crop.value?.crop.fits).toBe(true);
  });
});

describe('batch45 hunt: owner fixes + new quality options', () => {
  test('7 owner fixes ranked worst-first (beatSnappedRecut first)', () => {
    expect(BATCH45_OWNER_FIXES).toHaveLength(7);
    expect(BATCH45_OWNER_FIXES[0]).toContain('beatSnappedRecut');
    expect(BATCH45_OWNER_FIXES[6]).toContain('compositionScore');
  });
  test('4 new specs, advisory envelope', () => {
    expect(BATCH45_HUNT_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'mirror-wipe-reveal', 'shoe-lace-tie-check',
      'book-page-flip-payoff', 'plant-water-pour-check',
    ]);
    for (const s of BATCH45_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
  test('planners pass on supplied stake, block invented/sensitive/hook-stake', () => {
    expect(planMirrorWipeReveal({
      buyerDetail: STAKE, captionText: 'stall mirror, rent 5000 paid',
    }).verdict).toBe('pass');
    expect(planShoeLaceTieCheck({
      buyerDetail: STAKE, captionText: 'stall shoes tied',
      payoffLine: 'stall earned 3000 rupees',
    }).verdict).toBe('pass');
    expect(planBookPageFlipPayoff({
      buyerDetail: STAKE, captionText: 'stall ledger page',
      payoffLine: 'stall earned 3000 rupees',
    }).verdict).toBe('pass');
    expect(planPlantWaterPourCheck({
      buyerDetail: STAKE, captionText: 'stall plant, rent 5000 paid',
    }).verdict).toBe('pass');
    expect(planMirrorWipeReveal({
      buyerDetail: STAKE, captionText: 'stall mirror ९९९९ clear',
    }).verdict).toBe('block');
    expect(planShoeLaceTieCheck({
      buyerDetail: STAKE, captionText: 'stall shoes tied',
      payoffLine: 'stall earned five thousand guaranteed',
    }).verdict).toBe('block');
    expect(planBookPageFlipPayoff({
      hook: STAKE, captionText: 'stall ledger page',
      payoffLine: 'stall earned 3000 rupees',
    }).verdict).toBe('block');
    expect(planPlantWaterPourCheck({
      buyerDetail: STAKE, captionText: 'call 9876543210 stall',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planMirrorWipeReveal(bad).verdict).toBe('block');
      expect(planShoeLaceTieCheck(bad).verdict).toBe('block');
      expect(planBookPageFlipPayoff(bad).verdict).toBe('block');
      expect(planPlantWaterPourCheck(bad).verdict).toBe('block');
    }
  });
});
