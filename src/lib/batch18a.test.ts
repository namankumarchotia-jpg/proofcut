import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildAssSubtitleForRun,
  captionLayoutForFrame,
  measureRenderGeometry,
} from './assBuilder';
import { coverGridCropViolations, safeZoneViolations } from './brainRules';
import {
  alignedCaptionTimingsForScene,
  canvasCaptionColumn,
  karaokeHighlightState,
  usableAlignedTimings,
} from './canvasEffectsRenderer';
import {
  lintRunCoherence,
  plainCoherenceReason,
  plainCoherenceSummary,
  type LintSceneInput,
} from './coherenceLint';
import { canApproveReel } from './critiqueRules';
import {
  applyExportLoudnessToFloorRecord,
  auditFailureFloor,
  auditFirstThreeSeconds,
  failureFloorRecord,
  floorLoudnessFromExport,
  type FloorRunRecord,
} from './failureFloor';
import { buildLintInputs } from './lintInputs';
import { RAPID_LIST_DEFAULT_CONFIG, buildRapidListRecord } from './rapidListFormat';
import { createRecipe } from './reelRecipe';
import { describeApprovalState } from './studioUx';
import { sanitizeEarsWordMarks } from './ttsEarsHarness';
import type { ReelRun } from '../types/studio';

// Batch 18A — geometry measurement, export LUFS feedback, plan
// stamp (server test), word-mark persistence, canvas karaoke
// parity, L1-unverified plain copy. Dry fixtures, no quota, n=1.

const GOOD_RUN: FloorRunRecord = {
  shape: 'verdict_5',
  hook: '₹40,000 sat idle for a year',
  scene1: {
    voiceoverLine: 'I kept forty thousand rupees idle',
    onScreenCaption: '₹40,000 idle, zero earned',
    visualDescription: 'hands flipping a passbook, cash beside the idle balance',
    visualKind: 'premise',
  },
  scenes: [
    { durationSec: 2.4, visualKind: 'premise', caption: '₹40,000 idle, zero earned', hasMotion: true },
    { durationSec: 2.4, visualKind: 'proof', caption: 'the passbook shows it plainly' },
    { durationSec: 2.4, visualKind: 'stock', caption: 'inflation eats idle cash' },
    { durationSec: 2.4, visualKind: 'text_card', caption: 'idle cash is a slow loss' },
    { durationSec: 2.4, visualKind: 'text_card', caption: 'move it or lose it' },
  ],
  bgm: { present: true, bpm: 94, mood: 'calm', duckGain: 0.08, hasVoice: true },
  stance: { verdictLines: 4, totalLines: 5 },
  durationSec: 12,
  loudnessLufs: null,
  loudnessSource: 'unknown',
};

describe('batch18a geometry measurement (ass_layout)', () => {
  const standardRun = {
    title: 'Geometry',
    karaokeStyle: 'quiet_11pm',
    scenes: [
      {
        sceneNumber: 1,
        durationSec: 2.4,
        onScreenCaption: '₹40,000 idle, zero earned',
        voiceoverLine: 'I kept forty thousand rupees idle',
      },
      {
        sceneNumber: 2,
        durationSec: 2.4,
        onScreenCaption: 'inflation eats idle cash',
        voiceoverLine: 'Inflation eats idle cash every year',
      },
    ],
  } as never;

  it('standard caption box comes from renderer layout, cover inside band', () => {
    const geo = measureRenderGeometry({ run: standardRun });
    assert.equal(geo.source, 'ass_layout');
    assert.match(geo.note, /not a rendered-pixel measurement/);
    assert.ok(geo.captionBox);
    assert.equal(geo.captionBox!.x, 120); // batch-19 safe margin (was 76, outside the safe zone)
    assert.ok(geo.captionBox!.y > 480 && geo.captionBox!.y + geo.captionBox!.height < 1640);
    assert.deepEqual(coverGridCropViolations(geo.coverBoxes.filter((b) => b.label.includes('caption'))), []);
  });

  it('measured geometry replaces unmeasured fail in first-3s audit', () => {
    const geo = measureRenderGeometry({ run: standardRun });
    const audit = auditFirstThreeSeconds({
      hook: GOOD_RUN.hook,
      scene1: GOOD_RUN.scene1,
      scenes: GOOD_RUN.scenes,
      coverBoxes: geo.coverBoxes,
      captionBox: geo.captionBox ?? undefined,
      geometrySource: geo.source,
    });
    const cover = audit.checks.find((c) => c.id === 'cover_grid_safe')!;
    // Spoken subtitle at 67% height may sit below the band; the
    // point is the verdict is measured with named boxes/source,
    // never "unmeasured".
    assert.doesNotMatch(cover.evidence, /unmeasured, not assumed/);
    assert.match(cover.evidence, /Geometry source: ass_layout/);
    const soundOff = audit.checks.find((c) => c.id === 'sound_off_legibility')!;
    assert.match(soundOff.evidence, /caption box x=120/);
    assert.doesNotMatch(soundOff.evidence, /geometry not supplied/);
  });

  it('rapid-list geometry now passes the grid band (batch-19 redesign, measured)', () => {
    const points = Array.from({ length: 5 }, (_, i) => ({
      index: i + 1,
      kind: i === 4 ? ('cta' as const) : ('point' as const),
      spokenLine: i === 4 ? 'follow for the fix' : `point ${i + 1} hurts you`,
      label: i === 4 ? 'follow for the fix' : `mistake ${i + 1}`,
      visualQuery: `reaction ${i + 1}`,
    }));
    const record = buildRapidListRecord({
      config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount: 5 },
      titleHook: '5 reasons your savings lose',
      handle: '@creator',
      points,
      cardLaneNote: 'test',
    });
    const run = {
      title: 'Rapid geometry',
      karaokeStyle: 'quiet_11pm',
      rapidList: record,
      scenes: points.map((pt, i) => ({
        sceneNumber: i + 1,
        durationSec: 1.5,
        onScreenCaption: pt.label,
        voiceoverLine: pt.spokenLine,
      })),
    } as never;
    const geo = measureRenderGeometry({ run });
    const title = geo.coverBoxes.find((b) => b.label === 'rapid-list title')!;
    // Batch 18 measured title y~134 + subtitle zone at 88% failing;
    // batch 19 moved the stack into the band (title y=480,
    // subtitle zone bottom at the safe edge 1248).
    assert.equal(title.y, 480);
    assert.deepEqual(coverGridCropViolations(geo.coverBoxes), []);
    assert.ok(geo.captionBox && geo.captionBox.y + geo.captionBox.height <= 1248,
      'subtitle zone inside the safe zone');
  });

  it('empty caption yields null captionBox, never an invented box', () => {
    const run = {
      title: 'Empty',
      scenes: [{ sceneNumber: 1, durationSec: 2, onScreenCaption: '', voiceoverLine: '' }],
    } as never;
    const geo = measureRenderGeometry({ run });
    assert.equal(geo.captionBox, null);
  });

  it('adversarial: NaN/negative geometry is a violation, never a pass', () => {
    assert.equal(safeZoneViolations({ x: NaN, y: 900, width: 400, height: 100 }).length, 1);
    assert.equal(safeZoneViolations({ x: 200, y: 900, width: -5, height: 100 }).length, 1);
    assert.equal(safeZoneViolations({ x: 200, y: 900, width: 400, height: Infinity }).length, 1);
    assert.equal(coverGridCropViolations([{ label: 'x', y: NaN, height: 100 }]).length, 1);
    assert.equal(coverGridCropViolations([{ label: 'x', y: 700, height: -10 }]).length, 1);
    const audit = auditFirstThreeSeconds({
      hook: GOOD_RUN.hook,
      scene1: GOOD_RUN.scene1,
      scenes: GOOD_RUN.scenes,
      coverBoxes: [{ label: 'hook', y: NaN, height: 100 }],
      captionBox: { x: NaN, y: 900, width: 400, height: 100 },
    });
    assert.equal(audit.checks.find((c) => c.id === 'cover_grid_safe')!.pass, false);
    assert.equal(audit.checks.find((c) => c.id === 'sound_off_legibility')!.pass, false);
  });
});

describe('batch18a export-measured LUFS/TP feedback into floor', () => {
  it('measured in-band LUFS + TP passes; TP over ceiling fails despite LUFS', () => {
    const pass = auditFailureFloor({
      ...GOOD_RUN,
      loudnessLufs: -15.1,
      loudnessSource: 'measured',
      measuredTruePeakDb: -1.4,
    });
    assert.equal(pass.floorMet, true, pass.note);
    const tpFail = auditFailureFloor({
      ...GOOD_RUN,
      loudnessLufs: -15.1,
      loudnessSource: 'measured',
      measuredTruePeakDb: -0.2,
    });
    const g = tpFail.guarantees.find((x) => x.id === 'loudness_band')!;
    assert.equal(g.pass, false);
    assert.match(g.evidence, /true peak -0\.2 dBTP/);
    assert.match(g.fallbackAction, /limiter/);
  });

  it('non-finite measured values and invalid TP never pass', () => {
    for (const bad of [NaN, Infinity, -Infinity]) {
      const audit = auditFailureFloor({
        ...GOOD_RUN,
        loudnessLufs: bad,
        loudnessSource: 'measured',
      });
      assert.equal(audit.guarantees.find((g) => g.id === 'loudness_band')!.pass, false);
    }
    const badTp = auditFailureFloor({
      ...GOOD_RUN,
      loudnessLufs: -15,
      loudnessSource: 'measured',
      measuredTruePeakDb: NaN,
    });
    assert.equal(badTp.guarantees.find((g) => g.id === 'loudness_band')!.pass, false);
  });

  it('export feedback replaces unmeasured verdict, keeps other guarantees', () => {
    const before = failureFloorRecord(auditFailureFloor(GOOD_RUN));
    assert.ok(before.failing.includes('loudness_band'));
    const after = applyExportLoudnessToFloorRecord(before, {
      measuredLufs: -14.8,
      measuredTruePeakDb: -1.6,
      renderedAt: '2026-12-14T10:00:00.000Z',
    })!;
    assert.equal(after.floorMet, true);
    assert.deepEqual(after.failing, []);
    assert.equal(after.exportLoudness?.source, 'export_measured');
    assert.equal(after.exportLoudness?.loudnessPass, true);
    assert.match(after.note, /now PASSES on measurement/);
  });

  it('unmeasured export keeps loudness failing; absent record stays null', () => {
    const before = failureFloorRecord(auditFailureFloor(GOOD_RUN));
    const after = applyExportLoudnessToFloorRecord(before, { measuredLufs: null })!;
    assert.ok(after.failing.includes('loudness_band'));
    assert.equal(after.exportLoudness?.source, 'export_unmeasured');
    assert.equal(applyExportLoudnessToFloorRecord(null, { measuredLufs: -15 }), null);
    assert.equal(applyExportLoudnessToFloorRecord(undefined, { measuredLufs: -15 }), null);
  });

  it('out-of-band export measurement adds loudness failure honestly', () => {
    const before = failureFloorRecord(
      auditFailureFloor({ ...GOOD_RUN, loudnessLufs: -15, loudnessSource: 'measured' }),
    );
    assert.equal(before.floorMet, true);
    const after = applyExportLoudnessToFloorRecord(before, {
      measuredLufs: -19.5,
      measuredTruePeakDb: -3,
    })!;
    assert.equal(after.floorMet, false);
    assert.deepEqual(after.failing, ['loudness_band']);
    assert.equal(after.approvalBlocked, false, 'loudness is major, not catastrophic');
  });

  it('floorLoudnessFromExport only trusts finite measured values', () => {
    assert.deepEqual(floorLoudnessFromExport({ measuredLufs: -15, measuredTruePeakDb: -2 }), {
      loudnessLufs: -15,
      loudnessSource: 'measured',
      measuredTruePeakDb: -2,
    });
    assert.equal(floorLoudnessFromExport({ measuredLufs: NaN }).loudnessSource, 'unknown');
    assert.equal(floorLoudnessFromExport(null).loudnessSource, 'unknown');
    assert.equal(
      floorLoudnessFromExport({ measuredLufs: -15, measuredTruePeakDb: NaN }).measuredTruePeakDb,
      null,
    );
  });
});

describe('batch18a word-mark persistence', () => {
  const marks = [
    { word: 'idle', startSec: 0.4, endSec: 0.8, rmsDb: -18 },
    { word: 'cash', startSec: 1.2, endSec: 1.6 },
  ];

  it('sanitize round-trips through JSON save/load unchanged', () => {
    const saved = JSON.stringify({ eyesAndEars: { wordMarks: marks } });
    const loaded = JSON.parse(saved) as { eyesAndEars: { wordMarks: unknown } };
    assert.deepEqual(sanitizeEarsWordMarks(loaded.eyesAndEars.wordMarks), marks);
  });

  it('corrupt marks are dropped, never repaired into timing', () => {
    const dirty = [
      { word: 'ok', startSec: 0, endSec: 0.5 },
      { word: '', startSec: 0, endSec: 1 },
      { word: 'nan', startSec: NaN, endSec: 1 },
      { word: 'neg', startSec: -1, endSec: 1 },
      { word: 'inv', startSec: 2, endSec: 1 },
      { word: 'inf', startSec: 0, endSec: Infinity },
      'junk',
      null,
      { word: 'late', startSec: 3, endSec: 3.4, rmsDb: NaN, peakDb: -2 },
    ];
    assert.deepEqual(sanitizeEarsWordMarks(dirty), [
      { word: 'ok', startSec: 0, endSec: 0.5 },
      { word: 'late', startSec: 3, endSec: 3.4, peakDb: -2 },
    ]);
    assert.equal(sanitizeEarsWordMarks('nope'), undefined);
    assert.equal(sanitizeEarsWordMarks([]), undefined);
    assert.equal(sanitizeEarsWordMarks(undefined), undefined);
  });

  it('persisted marks drive ASS karaoke on re-render, scene-filtered', () => {
    // Same words spoken in scene 1 (0-2s) and scene 2 (2-4s); the
    // scene-2 caption must align to scene-2 marks, not scene-1.
    const wordMarks = [
      { word: 'idle', startSec: 0.2, endSec: 0.6 },
      { word: 'cash', startSec: 1.4, endSec: 1.8 },
      { word: 'idle', startSec: 2.3, endSec: 2.7 },
      { word: 'cash', startSec: 3.5, endSec: 3.9 },
    ];
    const run = {
      title: 'Marks',
      karaokeStyle: 'quiet_11pm',
      eyesAndEars: {
        sttEngineUsed: 'fixture-stt',
        transcriptLines: [
          { startSec: 0.2, endSec: 1.8, text: 'idle cash', sttEngine: 'fixture-stt' },
          { startSec: 2.3, endSec: 3.9, text: 'idle cash', sttEngine: 'fixture-stt' },
        ],
        wordMarks,
      },
      scenes: [
        { sceneNumber: 1, durationSec: 2, onScreenCaption: 'idle cash', voiceoverLine: 'idle cash', captionAnimation: 'word_stagger' },
        { sceneNumber: 2, durationSec: 2, onScreenCaption: 'idle cash', voiceoverLine: 'idle cash', captionAnimation: 'word_stagger' },
      ],
    } as never;
    const ass = buildAssSubtitleForRun({ run });
    const mainCaps = ass.split('\n').filter((l) => l.includes(',MainCap,'));
    assert.equal(mainCaps.length, 2, ass);
    // Scene 2 lead-in: first word at 2.3s, event anchored to speech
    // window start 2.3 — karaoke span for idle runs to cash at 3.5
    // (1.2s = 120cs pause gap), proving scene-2 marks were used.
    assert.match(mainCaps[1], /\\kf120/);
  });

  it('lint evidence reads persisted marks after save/load', () => {
    const recipe = createRecipe('serious_explainer', 'auto', 'test');
    const scenes = [
      { sceneNumber: 1, durationSec: 2.4, voiceoverLine: 'idle cash loses value', onScreenCaption: 'idle cash', concreteNouns: ['cash'] },
    ] as never;
    const inputs = buildLintInputs({
      scenes,
      materials: [],
      recipe,
      eyesAndEars: {
        sttEngineUsed: 'fixture-stt',
        transcriptLines: [],
        wordMarks: [
          { word: 'idle', startSec: 0.1, endSec: 0.5 },
          { word: 'cash', startSec: 0.6, endSec: 1.0 },
          { word: 'loses', startSec: 1.1, endSec: 1.6 },
          { word: 'value', startSec: 1.7, endSec: 2.2 },
        ],
        frames: [],
      } as never,
      voiceTimingSource: 'none',
      hasVoiceTrack: true,
      isAssetVerified: () => true,
    });
    assert.equal(inputs[0].voiceScriptMatch, 'matched');
    assert.equal(inputs[0].voiceTimingSource, 'measured_stt');
  });
});

describe('batch18a canvas karaoke parity', () => {
  const timings = [
    { word: 'idle', index: 0, startSec: 0.5, endSec: 0.9 },
    { word: 'cash', index: 1, startSec: 1.8, endSec: 2.2 },
    { word: 'loses', index: 2, startSec: 2.3, endSec: 2.8 },
  ];

  it('pause gap keeps previous word current (ASS \\kf parity)', () => {
    const gap = karaokeHighlightState(timings, 1.3);
    assert.equal(gap.currentIdx, 0);
    assert.equal(gap.inPauseGap, true);
    assert.equal(gap.wordProgress, 1);
  });

  it('lead-in has no current word; after end last word stays', () => {
    assert.equal(karaokeHighlightState(timings, 0.2).currentIdx, -1);
    assert.equal(karaokeHighlightState(timings, 9).currentIdx, 2);
    assert.equal(karaokeHighlightState([], 1).currentIdx, -1);
    // Batch 61 flip (batch60 hunt #4): NaN time throws unmeasured
    // instead of silently reading as no-highlight.
    assert.throws(() => karaokeHighlightState(timings, NaN), /unmeasured/);
  });

  it('aligned timings must describe this caption', () => {
    assert.ok(usableAlignedTimings(timings, 'idle cash loses'));
    assert.ok(usableAlignedTimings(timings, 'IDLE CASH LOSES'));
    assert.equal(usableAlignedTimings(timings, 'idle cash wins'), null);
    assert.equal(usableAlignedTimings(timings, 'idle cash'), null);
    assert.equal(
      usableAlignedTimings(
        [{ word: 'idle', index: 0, startSec: NaN, endSec: 1 }],
        'idle',
      ),
      null,
    );
    assert.equal(
      usableAlignedTimings(
        [
          { word: 'idle', index: 0, startSec: 2, endSec: 2.5 },
          { word: 'cash', index: 1, startSec: 1, endSec: 1.5 },
        ],
        'idle cash',
      ),
      null,
      'non-monotonic marks rejected',
    );
  });

  it('canvas caption column mirrors ASS layout at half scale', () => {
    for (const extraMargin of [false, true]) {
      const layout = captionLayoutForFrame({
        playResX: 1080,
        playResY: 1920,
        baseFontSizePx: 36,
        extraMargin,
      });
      const col = canvasCaptionColumn(
        extraMargin ? 'extra_margin_night' : 'instagram_reels_standard',
      );
      assert.equal(col.leftPad * 2, layout.marginL);
      assert.equal(col.safeMaxW * 2, layout.safeWidthPx);
      assert.equal((540 - col.leftPad - col.safeMaxW) * 2, layout.marginR);
    }
  });

  it('scene aligned timings: word marks exact, estimate disclosed otherwise', () => {
    const aligned = alignedCaptionTimingsForScene({
      captionText: 'idle cash',
      sceneStartSec: 0,
      sceneDurationSec: 2.4,
      wordMarks: [
        { word: 'idle', startSec: 0.5, endSec: 0.9 },
        { word: 'cash', startSec: 1.8, endSec: 2.2 },
        { word: 'other', startSec: 5, endSec: 5.5 },
      ],
    });
    assert.equal(aligned.source, 'word_alignment');
    assert.equal(aligned.timings?.[1].startSec, 1.8, 'directed pause preserved');

    const none = alignedCaptionTimingsForScene({
      captionText: 'idle cash',
      sceneStartSec: 0,
      sceneDurationSec: 2.4,
    });
    assert.equal(none.timings, null);
    assert.equal(none.source, 'estimated_spread');
    assert.match(none.reason, /estimated/);
  });
});

describe('batch18a L1-unverified plain copy', () => {
  const recipe = createRecipe('serious_explainer', 'auto', 'test');
  const baseInput: LintSceneInput = {
    sceneNumber: 1,
    sceneStartSec: 0,
    sceneEndSec: 2.4,
    voiceLineStartSec: 0,
    voiceLineEndSec: 2.4,
    voiceTimingSource: 'estimated_from_measured_total',
    concreteNouns: ['cash'],
    assetTags: ['cash'],
    captionStyle: 'word_stagger',
    assetVerified: true,
    isTextCard: false,
    recipe,
    hasVoiceTrack: true,
  };

  it('unverified L1 copy is plain, honest, and still blocking', () => {
    const report = lintRunCoherence([baseInput]);
    assert.equal(report.allPassed, false);
    assert.ok(report.unverifiedRules?.some((r) => r.rule === 'L1'));
    const l1 = report.scenes[0].results.find((r) => r.rule === 'L1')!;
    const plain = plainCoherenceReason(l1);
    assert.match(plain, /could not check that the voice lines up/);
    assert.match(plain, /estimated from the total length, not measured/);
    assert.match(plain, /not being shown as checked/);
    assert.doesNotMatch(plain, /measured_stt|word-share|L1/);
    const summary = plainCoherenceSummary(report);
    assert.match(summary, /could not check voice timing/);
    assert.match(summary, /stays blocked/);
  });

  it('approval reason and approval state use plain copy', () => {
    const report = lintRunCoherence([baseInput]);
    const run = {
      decision: 'make_reel',
      approvalStatus: 'blocked_failed_lint',
      critique: { verdict: 'PASS', overallScore: 8, failedReasons: [] },
      hookScore: { score: 8 },
      selectedThumbnailId: 'first_frame',
      coherenceLint: report,
    } as unknown as Pick<
      ReelRun,
      'decision' | 'critique' | 'approvalStatus' | 'hookScore' | 'selectedThumbnailId' | 'coherenceLint' | 'pacingAcceptance' | 'rapidList' | 'failureFloor'
    >;
    const gate = canApproveReel(run);
    assert.equal(gate.allowed, false);
    assert.match(gate.reason!, /could not check voice timing/);
    const state = describeApprovalState(run);
    assert.ok(state.reasons.some((r) => /could not check that the voice lines up/.test(r)));
    assert.ok(state.fixes.some((f) => /measured from the audio|guided take/.test(f)));
  });

  it('measured L1 failure copy stays a failure, not unverified', () => {
    const report = lintRunCoherence([
      {
        ...baseInput,
        voiceTimingSource: 'measured_stt',
        voiceScriptMatch: 'matched',
        voiceLineStartSec: 0,
        voiceLineEndSec: 3.5,
      },
    ]);
    const l1 = report.scenes[0].results.find((r) => r.rule === 'L1')!;
    assert.equal(l1.status, 'fail');
    assert.match(plainCoherenceReason(l1), /does not line up/);
    assert.match(plainCoherenceSummary(report), /check failed on scene 1/);
  });
});
