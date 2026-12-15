// Batch 46 part C — pinned owner defects + strict guards + quality.
// In-memory only with fake numbers; no real ledger/store/data file
// touched, no provider calls.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  buildAssSubtitleForRun, captionLayoutForFrame, escapeAssText,
} from '../src/lib/assBuilder';
import {
  SCENE_TRANSITIONS, assignEditingCraftToScenes,
  computeKenBurnsTransform, computeTransitionState,
  transformTextForAnimation,
} from '../src/lib/editingEffects';
import {
  EFFECT_PRESETS, presetToRecipe, recipeToPresetState,
} from '../src/lib/effectPresets';
import {
  assessCaptionFragment, guardCaptionRepair, lintCreatorCaption,
  normalizeAndLintCaption,
} from '../src/lib/captionRules';
import {
  PIXEL_TEXT_ZONES, auditPixelGeometry, luminanceStats,
  pixelGridFromRgbBytes,
} from '../src/lib/framePixelSampling';
import {
  arcCaptionChunks, fitCanvasCaptionLines, karaokeHighlightState,
  usableAlignedTimings, wrapCanvasText,
} from '../src/lib/canvasEffectsRenderer';
import {
  TEXT_SAFE_INSETS, auditLayoutOverlaps, requireLayoutBox,
  safeTextBox, subtractTimeWindows,
} from '../src/lib/layoutSafeZones';
import {
  BATCH46_HUNT_QUALITY_SPECS, BATCH46_OWNER_FIXES,
  planBackpackZipCloseCheck, planDeskLampClickGlow,
  planMugSteamRiseCheck, planNotebookSpiralClose,
  strictArcChunks, strictAssBuild, strictAssLayout,
  strictAssignEditingCraft, strictCanvasFit, strictCanvasWrap,
  strictCaptionFragment, strictCaptionLint, strictEditingTransform,
  strictEscapeAssText, strictGuardCaptionRepair, strictKaraokeHighlight,
  strictKenBurns, strictLayoutOverlapAudit, strictLuminanceStats,
  strictNormalizeCaption, strictPixelGeometryAudit, strictPixelGrid,
  strictPresetToRecipe, strictRecipeToPresetState, strictSafeTextBox,
  strictCardSequencing, strictSubtractWindows, strictTransitionState,
  strictUsableAlignedTimings,
} from './batch46HuntOptions';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const ASS_RUN = {
  title: 'stall reel',
  scenes: [{ onScreenCaption: 'stall rent paid', voiceoverLine: 'stall rent paid today', durationSec: 3 }],
};
const MEASURE = (s: string) => s.length * 10;

describe('batch46 hunt: pinned owner defects (fixed batch47)', () => {
  test('assBuilder sensitive blocks, count-up verbatim, degrade, bounds', () => {
    expect(() => buildAssSubtitleForRun({
      run: { title: 't', scenes: [{ onScreenCaption: 'call 9876543210 now', durationSec: 3 }] },
    } as never)).toThrow(/sensitive/);
    const ass = buildAssSubtitleForRun({
      run: { title: 't', scenes: [{ onScreenCaption: 'rent 5000 paid', durationSec: 3, captionAnimation: 'number_count_up' }] },
    } as never);
    expect(ass).toContain('rent 5000 paid');
    expect(ass).not.toContain('750');
    expect(buildAssSubtitleForRun({ run: ASS_RUN, karaokeStyle: 'banana' } as never)).toContain('banana');
    expect(buildAssSubtitleForRun(null as never)).toBe('');
    expect(() => captionLayoutForFrame({
      playResX: 1e9, playResY: 1e9, baseFontSizePx: 1e6,
    })).toThrow();
    expect(escapeAssText('rent\u{E0001}5000')).not.toContain('\u{E0001}');
  });
  test('editingEffects count-up verbatim; NaN degrade; unknowns named', () => {
    expect(transformTextForAnimation({
      animation: 'number_count_up', text: 'rent 5000 paid', sceneProgress: 0,
    }).displayText).toBe('rent 5000 paid');
    expect(Number.isFinite(computeKenBurnsTransform({
      sceneProgress: NaN, sceneElapsedSec: NaN,
    }).scale)).toBe(true);
    const nan = computeTransitionState('banana' as never, NaN);
    expect(nan.active).toBe(false);
    expect(Number.isFinite(nan.incomingAlpha)).toBe(true);
    const assigned = assignEditingCraftToScenes({
      scenes: [{ onScreenCaption: 'hi there friend', durationSec: -2 }],
      karaokeStyle: 'bold_pop', captionAnimationOverride: 'banana',
      recipe: {
        edit: { transitionSet: [], kenBurns: [], punchIns: 'false' },
        caption: { style: 'banana' },
      },
    } as never);
    expect(assigned[0].captionAnimation).not.toBe('banana' as never);
    expect(assigned[0].punchInAtSec == null || assigned[0].punchInAtSec >= 0).toBe(true);
    expect(assignEditingCraftToScenes(null as never)).toEqual([]);
  });
  test('effectPresets mismatched/garbage degrade null; key order matches', () => {
    expect(presetToRecipe(EFFECT_PRESETS[0], {
      style: 'static', wordsPerLine: -5, position: 'centre', highlightColour: 'white',
    } as never)).toBeNull();
    expect(presetToRecipe(EFFECT_PRESETS[3], {
      kind: 'cut', durationMs: -999, onBeat: 'false',
    } as never)).toBeNull();
    expect(recipeToPresetState({
      techniqueId: 'zoom_keyframes', source: 'code',
      params: { toScale: 1.15, fromScale: 1, anchor: 'subject', easing: 'ease_in_out' },
    }).presetId).not.toBeNull();
    expect(recipeToPresetState(null as never).presetId).toBeNull();
    expect(Object.isFrozen(EFFECT_PRESETS)).toBe(true);
  });
  test('captionRules sensitive/placeholder/homoglyph fail; repair exact', () => {
    expect(lintCreatorCaption('call 9876543210 or mail a@b.com').passed).toBe(false);
    expect(lintCreatorCaption('[rent figure] is gone').passed).toBe(false);
    expect(lintCreatorCaption('unl\u043eck your stall').passed).toBe(false);
    expect(lintCreatorCaption('१. rent is gone').passed).toBe(false);
    const rewritten = normalizeAndLintCaption(
      'x', 'banana' as never, 'l', '1. follow for more #a #b',
      { repair: 'false' } as never);
    expect(rewritten.text).toBe('1. follow for more #a #b');
    const guarded = guardCaptionRepair({
      original: 'call 9876543210 now please', repaired: 'cash melts every',
    });
    expect(guarded.caption).not.toContain('9876543210');
    expect(guarded.disclosure ?? '').not.toContain('9876543210');
    expect(assessCaptionFragment('किराया खत्म हो गया है').complete).toBe(false);
    expect(assessCaptionFragment('[rent] is gone now').complete).toBe(false);
  });
  test('framePixelSampling fractional/bpp/alpha/coverage/forged degrade', () => {
    expect(pixelGridFromRgbBytes({
      width: 2.5, height: 2, bytes: new Uint8Array(100), provenance: 'x',
    } as never).luminance).toHaveLength(0);
    expect(pixelGridFromRgbBytes({
      width: 2, height: 2, bytes: new Uint8Array(100),
      bytesPerPixel: 5, provenance: 'call 9876543210',
    } as never).provenance).not.toContain('9876543210');
    expect(pixelGridFromRgbBytes({
      width: 1, height: 1, bytes: new Uint8Array([255, 255, 255, 0]),
      bytesPerPixel: 4, provenance: 'declared',
    }).luminance).toEqual([null]);
    expect(luminanceStats([0.1, 0.2, 0.3], 1).coverage).toBeLessThanOrEqual(1);
    expect(luminanceStats([0.1, 0.2, 0.3], 1).measured).toBe(false);
    expect(auditPixelGeometry({
      width: 2, height: 2, luminance: [0, 0, 0, 0], provenance: 'forged',
    } as never).measured).toBe(false);
  });
  // Items 6-7 fixed at source in batch47: the pinned defects now
  // fail closed / are named instead of silently corrupting.
  test('canvasEffectsRenderer shred/NaN/drop-all/silent karaoke (fixed batch47)', () => {
    const ctx = { measureText: (s: string) => ({ width: s.length * 10 }) };
    expect(() => wrapCanvasText(ctx as never, 'hello world', 0)).toThrow(/maxWidth/);
    expect(() => wrapCanvasText(
      { measureText: () => ({ width: NaN }) } as never, 'hello world again', 50,
    )).toThrow(/measure probe/);
    expect(() => fitCanvasCaptionLines({
      text: 'hello world', maxWidth: NaN, baseFontPx: NaN, maxLines: 0,
      measureAt: () => () => NaN,
    })).toThrow(/maxWidth|baseFontPx|maxLines/);
    expect(() => arcCaptionChunks('hello world again', NaN)).toThrow(/maxChars/);
    expect(() => karaokeHighlightState([
      { startSec: 5, endSec: 6 }, { startSec: 0, endSec: 1 },
    ], 0.5)).toThrow(/unsorted/);
    expect(usableAlignedTimings([
      { word: 'rent', startSec: 1, endSec: 1 },
      { word: 'paid', startSec: 1, endSec: 1 },
    ] as never, 'rent paid')).toBeNull();
  });
  test('layoutSafeZones frozen insets; sensitive label; forged box (fixed batch47)', () => {
    expect(safeTextBox(1e9, 1e9)).toBeNull();
    const audit = auditLayoutOverlaps([
      { label: 'call 9876543210', x: NaN, y: 0, w: 10, h: 10 },
    ]);
    expect(audit[0].corrupt).toBe(true);
    expect(audit[0].disclosure).not.toContain('9876543210');
    expect(() => requireLayoutBox(
      { x: NaN, y: 0, w: -5, h: 0 } as never, 'ctx')).toThrow(/unmeasured/);
    expect(subtractTimeWindows(0, 1e12, [{ startSec: 5, endSec: 6 }])).toEqual([]);
  });
});

describe('batch46 hunt: strict guards fail closed', () => {
  test('ass guards', () => {
    expect(strictAssBuild({ run: ASS_RUN }).verdict).toBe('warn'); // disclosed unmeasured render
    expect(strictAssBuild({
      run: { scenes: [{ onScreenCaption: 'call 9876543210 now', durationSec: 3 }] },
    }).verdict).toBe('block');
    expect(strictAssBuild({ run: ASS_RUN, karaokeStyle: 'banana' }).verdict).toBe('block');
    expect(strictAssBuild(null).verdict).toBe('block');
    expect(strictAssBuild({ run: ASS_RUN, playResX: 1e9 }).verdict).toBe('block');
    expect(strictAssLayout({ playResX: 1080, playResY: 1920, baseFontSizePx: 40 }).verdict).toBe('pass');
    expect(strictAssLayout({ playResX: 1e9, playResY: 1e9, baseFontSizePx: 1e6 }).verdict).toBe('block');
    expect(strictAssLayout({ playResX: 1080, playResY: 1920, baseFontSizePx: 40, uppercase: 'false' }).verdict).toBe('block');
    expect(strictEscapeAssText('stall rent paid').verdict).toBe('pass');
    expect(strictEscapeAssText('rent\u{E0001}5000').verdict).toBe('block');
  });
  test('editing guards', () => {
    expect(strictEditingTransform({
      animation: 'word_stagger', text: 'stall rent paid', sceneProgress: 0.5,
    }).verdict).toBe('pass');
    expect(strictEditingTransform({
      animation: 'number_count_up', text: 'rent 5000 paid', sceneProgress: 0,
    }).verdict).toBe('block');
    expect(strictEditingTransform({
      animation: 'banana', text: 'stall rent', sceneProgress: 0.5,
    }).verdict).toBe('block');
    expect(strictKenBurns({ sceneProgress: 0.5, sceneElapsedSec: 1 }).verdict).toBe('pass');
    expect(strictKenBurns({ sceneProgress: NaN, sceneElapsedSec: 1 }).verdict).toBe('block');
    expect(strictKenBurns({ preset: 'banana', sceneProgress: 0.5, sceneElapsedSec: 1 }).verdict).toBe('block');
    expect(strictTransitionState('crossfade', 0.1).verdict).toBe('pass');
    expect(strictTransitionState('banana', 0.1).verdict).toBe('block');
    expect(strictTransitionState('crossfade', NaN).verdict).toBe('block');
    expect(strictAssignEditingCraft({
      scenes: [{ onScreenCaption: 'stall rent paid', durationSec: 3 }],
      karaokeStyle: 'bold_pop',
    }).verdict).toBe('pass');
    expect(strictAssignEditingCraft({
      scenes: [{ onScreenCaption: 'hi there', durationSec: -2 }],
      karaokeStyle: 'bold_pop', captionAnimationOverride: 'banana',
    }).verdict).toBe('block');
    expect(strictAssignEditingCraft(null).verdict).toBe('block');
    // Frozen at source batch47: mutation itself throws.
    expect(Object.isFrozen(SCENE_TRANSITIONS)).toBe(true);
    expect(() => {
      (SCENE_TRANSITIONS[0] as { durationSec: number }).durationSec = 99;
    }).toThrow();
  });
  test('preset guards', () => {
    expect(strictPresetToRecipe(EFFECT_PRESETS[0], EFFECT_PRESETS[0].step.params).verdict).toBe('pass');
    expect(strictPresetToRecipe(EFFECT_PRESETS[0], {
      style: 'static', wordsPerLine: -5, position: 'centre', highlightColour: 'white',
    }).verdict).toBe('block');
    expect(strictPresetToRecipe(EFFECT_PRESETS[3], {
      kind: 'cut', durationMs: -999, onBeat: 'false',
    }).verdict).toBe('block');
    expect(strictPresetToRecipe({ id: 'forged', step: { techniqueId: 'zoom_keyframes' } },
      EFFECT_PRESETS[0].step.params).verdict).toBe('block');
    const reordered = strictRecipeToPresetState({
      techniqueId: 'zoom_keyframes', source: 'code',
      params: { toScale: 1.15, fromScale: 1, anchor: 'subject', easing: 'ease_in_out' },
    });
    expect(reordered.value?.state.presetId).toBe('slow-push-in');
    expect(strictRecipeToPresetState(null).verdict).toBe('block');
    expect(strictRecipeToPresetState({
      techniqueId: 'speed_ramp', source: 'code',
      params: { startSpeed: -2, endSpeed: 0, rampAt: 'banana' },
    }).verdict).toBe('block');
  });
  test('caption guards', () => {
    expect(strictCaptionLint('stall rent paid, counter open').verdict).toBe('pass');
    expect(strictCaptionLint('call 9876543210 now').verdict).toBe('block');
    expect(strictCaptionLint('[rent figure] is gone').verdict).toBe('block');
    expect(strictCaptionLint('unl\u043eck your stall').verdict).toBe('block');
    expect(strictCaptionLint('follow for more').verdict).toBe('block');
    expect(strictNormalizeCaption('a', 'plain', 'label',
      'stall rent paid', { repair: false }).verdict).toBe('pass');
    expect(strictNormalizeCaption('a', 'plain', 'label',
      '1. follow for more #a #b', { repair: 'false' }).verdict).toBe('block');
    expect(strictGuardCaptionRepair({
      original: 'stall rent paid today', repaired: 'cash melts every',
    }).verdict).toBe('warn');
    expect(strictGuardCaptionRepair({
      original: 'call 9876543210 now please', repaired: 'cash melts every',
    }).verdict).toBe('block');
    expect(strictCaptionFragment('stall rent paid today').verdict).toBe('pass');
    expect(strictCaptionFragment('किराया खत्म हो गया है').verdict).toBe('block');
    expect(strictCaptionFragment('[rent] is gone now').verdict).toBe('block');
  });
  test('pixel guards', () => {
    const bytes = new Uint8Array(16 * 16 * 3).fill(200);
    expect(strictPixelGrid({
      width: 16, height: 16, bytes, provenance: 'declared test frame',
    }).verdict).toBe('warn'); // provenance declared, not verified
    expect(strictPixelGrid({
      width: 2.5, height: 2, bytes: new Uint8Array(100), provenance: 'x',
    }).verdict).toBe('block');
    expect(strictPixelGrid({
      width: 2, height: 2, bytes: new Uint8Array(100),
      bytesPerPixel: 5, provenance: 'call 9876543210',
    }).verdict).toBe('block');
    expect(strictPixelGrid({
      width: 1, height: 1, bytes: new Uint8Array([255, 255, 255, 0]),
      bytesPerPixel: 4, provenance: 'declared',
    }).verdict).toBe('block');
    expect(strictLuminanceStats([0.1, 0.2, 0.3], 3).verdict).toBe('pass');
    expect(strictLuminanceStats([0.1, 0.2, 0.3], 1).verdict).toBe('block');
    expect(strictPixelGeometryAudit({
      width: 2, height: 2, luminance: [0, 0, 0, 0], provenance: 'forged',
    }).verdict).toBe('block');
    const grid = strictPixelGrid({
      width: 16, height: 16, bytes, provenance: 'declared test frame',
    }).value!.grid;
    expect(strictPixelGeometryAudit(grid).verdict).toBe('block'); // no text evidence
    expect(Object.isFrozen(PIXEL_TEXT_ZONES)).toBe(true);
    expect(() => {
      (PIXEL_TEXT_ZONES[0] as { y0: number }).y0 = 0.99;
    }).toThrow();
  });
  test('canvas guards', () => {
    expect(strictCanvasWrap(MEASURE, 'stall rent paid', 100).verdict).toBe('pass');
    expect(strictCanvasWrap(MEASURE, 'hello world', 0).verdict).toBe('block');
    expect(strictCanvasWrap(() => NaN, 'hello world again', 100).verdict).toBe('block');
    expect(strictCanvasFit({
      text: 'stall rent paid today', maxWidth: 200, baseFontPx: 40,
      maxLines: 3, measureAt: (px: number) => (s: string) => s.length * px * 0.5,
    }).verdict).toBe('pass');
    expect(strictCanvasFit({
      text: 'hello world', maxWidth: NaN, baseFontPx: NaN, maxLines: 0,
      measureAt: () => () => NaN,
    }).verdict).toBe('block');
    expect(strictArcChunks('stall rent paid today', 12).verdict).toBe('pass');
    expect(strictArcChunks('hello world again', NaN).verdict).toBe('block');
    expect(strictKaraokeHighlight([
      { startSec: 0, endSec: 1 }, { startSec: 1, endSec: 2 },
    ], 0.5).verdict).toBe('pass');
    expect(strictKaraokeHighlight([
      { startSec: 5, endSec: 6 }, { startSec: 0, endSec: 1 },
    ], 0.5).verdict).toBe('block');
    expect(strictUsableAlignedTimings([
      { word: 'rent', startSec: 0, endSec: 1 },
      { word: 'paid', startSec: 1, endSec: 2 },
    ], 'rent paid').verdict).toBe('pass');
    expect(strictUsableAlignedTimings([
      { word: 'rent', startSec: 1, endSec: 1 },
      { word: 'paid', startSec: 1, endSec: 1 },
    ], 'rent paid').verdict).toBe('block');
  });
  test('layout guards', () => {
    expect(strictSafeTextBox(1080, 1920).verdict).toBe('pass');
    expect(strictSafeTextBox(1e9, 1e9).verdict).toBe('block');
    expect(strictLayoutOverlapAudit([
      { label: 'title', x: 120, y: 500, w: 200, h: 80 },
      { label: 'caption', x: 120, y: 900, w: 200, h: 80 },
    ]).verdict).toBe('pass');
    expect(strictLayoutOverlapAudit([
      { label: 'call 9876543210', x: NaN, y: 0, w: 10, h: 10 },
    ]).verdict).toBe('block');
    expect(strictLayoutOverlapAudit([
      { label: 'title', x: 0, y: 0, w: 100, h: 100 },
      { label: 'title', x: 500, y: 500, w: 10, h: 10 },
    ]).verdict).toBe('block');
    expect(strictCardSequencing({
      cardLabel: 'card', cardRect: { label: 'card', x: 0, y: 0, w: 100, h: 100 },
      elements: [{ id: 'a', rect: { label: 'title', x: 500, y: 500, w: 10, h: 10 } }],
    }).verdict).toBe('pass');
    expect(strictCardSequencing({
      cardLabel: 'card', cardRect: { label: 'card', x: 0, y: 0, w: 100, h: 100 },
      elements: [
        { id: 'a', rect: { label: 'card', x: 500, y: 500, w: 10, h: 10 } },
        { id: 'a', rect: { label: 'x', x: 0, y: 0, w: 10, h: 10 } },
      ],
    }).verdict).toBe('block');
    expect(strictSubtractWindows(0, 9, [{ startSec: 3, endSec: 4 }]).verdict).toBe('pass');
    expect(strictSubtractWindows(0, 1e12, [{ startSec: 5, endSec: 6 }]).verdict).toBe('block');
    // Insets frozen at source in batch47: mutation throws and the
    // canonical safe box still measures.
    expect(Object.isFrozen(TEXT_SAFE_INSETS)).toBe(true);
    expect(() => {
      (TEXT_SAFE_INSETS as { left: number }).left = 0;
    }).toThrow(TypeError);
    expect(TEXT_SAFE_INSETS.left).toBe(120);
    expect(strictSafeTextBox(1080, 1920).verdict).toBe('pass');
  });
});

describe('batch46 hunt: owner fixes + new quality options', () => {
  test('7 ranked fixes, assBuilder first', () => {
    expect(BATCH46_OWNER_FIXES).toHaveLength(7);
    expect(BATCH46_OWNER_FIXES[0]).toContain('assBuilder');
    expect(BATCH46_OWNER_FIXES[6]).toContain('layoutSafeZones');
  });
  test('4 specs advisory envelope; planners stake/figure gates', () => {
    expect(BATCH46_HUNT_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'desk-lamp-click-glow', 'notebook-spiral-close',
      'mug-steam-rise-check', 'backpack-zip-close-check',
    ]);
    for (const s of BATCH46_HUNT_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
    expect(planDeskLampClickGlow({
      buyerDetail: STAKE, captionText: 'stall lamp, rent 5000 paid',
    }).verdict).toBe('pass');
    expect(planNotebookSpiralClose({
      buyerDetail: STAKE, captionText: 'stall notebook closing',
      payoffLine: 'stall earned 3000 rupees',
    }).verdict).toBe('pass');
    expect(planMugSteamRiseCheck({
      buyerDetail: STAKE, captionText: 'stall mug steam rising',
      payoffLine: 'stall rent 5000 paid',
    }).verdict).toBe('pass');
    expect(planBackpackZipCloseCheck({
      buyerDetail: STAKE, captionText: 'stall backpack, rent 5000 paid',
    }).verdict).toBe('pass');
    // Invented figures: digits, Devanagari, spelled, guarantee.
    expect(planDeskLampClickGlow({
      buyerDetail: STAKE, captionText: 'stall lamp 9999 paid',
    }).verdict).toBe('block');
    expect(planMugSteamRiseCheck({
      buyerDetail: STAKE, captionText: 'stall mug steam',
      payoffLine: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    expect(planNotebookSpiralClose({
      buyerDetail: STAKE, captionText: 'stall notebook',
      payoffLine: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    expect(planBackpackZipCloseCheck({
      buyerDetail: STAKE, captionText: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
    expect(planDeskLampClickGlow({
      hook: STAKE, captionText: 'stall lamp, rent 5000 paid',
    }).verdict).toBe('block');
    expect(planBackpackZipCloseCheck({
      buyerDetail: 'stall rent 5000 paid, otp 123456',
      captionText: 'stall backpack zipped',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planDeskLampClickGlow(bad).verdict).toBe('block');
      expect(planNotebookSpiralClose(bad).verdict).toBe('block');
      expect(planMugSteamRiseCheck(bad).verdict).toBe('block');
      expect(planBackpackZipCloseCheck(bad).verdict).toBe('block');
    }
  });
});
