/**
 * Batch 28 piece B — owner-module fixes for batch-27 defects 5-8.
 * Corrupt inputs read unmeasured/block at source; legitimate inputs
 * keep their previous behaviour (asserted alongside each guard).
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  cropWindowForFocalPoint,
  frameInFrameLayout,
  scoreComposition,
  verticalCropWindow,
} from './compositionScore';
import {
  castConsistencyAudit,
  complementaryCorrection,
  estimateCast,
} from './colourCast';
import { deriveTypeScale, typeScaleSize } from './typeScale';
import {
  auditLayoutOverlaps,
  coverSafeViolations,
  planCardSceneSequencing,
} from './layoutSafeZones';
import { captionBandContrastRatio } from './captionRules';
import { computeProofSummary, interpretPostOutcome } from './proofStats';
import {
  parseFountainScript,
  parseScreenplayFile,
} from './screenplayParser';
import {
  BACKOFF_DEFAULTS,
  BACKOFF_MIN_FLOOR_MS,
  computeBackoffMs,
  computeBackoffMsDetailed,
} from './llmResilience';
import type { CreatorBaseline, PostOutcome } from '../types/studio';

describe('defect 5: compositionScore', () => {
  test('negative-size and NaN boxes are unmeasured, not plausible scores', () => {
    for (const subjectBox of [
      { x: 0.3, y: 0.3, w: -0.5, h: -0.5 },
      { x: NaN, y: 0.3, w: 0.2, h: 0.2 },
      { x: 0.3, y: 0.3, w: 0, h: 0.2 },
      { x: 0.3, y: 0.3, w: 1.5, h: 0.2 },
      { x: 2, y: 0.3, w: 0.2, h: 0.2 },
    ]) {
      const r = scoreComposition({ subjectBox, canvasAspect: 9 / 16 });
      assert.equal(r.measured, false, JSON.stringify(subjectBox));
      assert.equal(r.focalPoint, 'unmeasured');
      assert.ok(Number.isNaN(r.score));
      assert.match(r.reasons.join(' '), /unmeasured/);
    }
    const badAspect = scoreComposition({
      subjectBox: { x: 0.3, y: 0.3, w: 0.2, h: 0.2 },
      canvasAspect: NaN,
    });
    assert.equal(badAspect.measured, false);
  });

  test('legit box still scores; partial clipping is unmeasured (batch34)', () => {
    const ok = scoreComposition({
      subjectBox: { x: 1 / 3 - 0.1, y: 1 / 3 - 0.1, w: 0.2, h: 0.2 },
      canvasAspect: 9 / 16,
    });
    assert.equal(ok.measured, true);
    assert.ok(ok.score > 0.9);
    // Batch34: clamping a clipped box invented its centre; the true
    // centre is off-frame, so clipped boxes are unmeasured.
    const clipped = scoreComposition({
      subjectBox: { x: -0.1, y: 0.3, w: 0.3, h: 0.3 },
      canvasAspect: 9 / 16,
    });
    assert.equal(clipped.measured, false);
    assert.equal(clipped.focalPoint, 'unmeasured');
    assert.match(clipped.reasons.join(' '), /clipped/);
  });

  test('crop helpers flag corrupt geometry instead of clamping silently', () => {
    const bad = verticalCropWindow({
      sourceW: 1920, sourceH: 1080,
      subjectBox: { x: NaN, y: 0.3, w: 0.2, h: 0.2 },
    });
    assert.equal(bad.measured, false);
    assert.equal(bad.fits, false);
    assert.ok(Number.isNaN(bad.subjectFocalFrac.x));
    const good = verticalCropWindow({
      sourceW: 1920, sourceH: 1080,
      subjectBox: { x: 0.18, y: 0.3, w: 0.14, h: 0.4 },
    });
    assert.equal(good.measured, true);
    assert.equal(good.fits, true);

    const badFocal = cropWindowForFocalPoint({
      sourceW: 1920, sourceH: 1080, focal: { x: NaN, y: 0.4 },
    });
    assert.equal(badFocal.measured, false);
    assert.equal(badFocal.fits, false);

    const layout = frameInFrameLayout({ innerWidthFrac: NaN, canvasAspect: Infinity });
    assert.ok(Number.isFinite(layout.inner.w) && Number.isFinite(layout.inner.h));
    // Corrupt layout params are unmeasured (batch46), and the width
    // clamp is observable with a wide inner aspect (default aspects
    // shrink to reserve the caption band).
    assert.equal(layout.measured, false);
    assert.equal(
      frameInFrameLayout({ innerWidthFrac: 2, innerAspect: 2 }).inner.w,
      0.94,
    );
  });
});

describe('defect 5: colourCast', () => {
  test('NaN mean is unmeasured and prescribes no correction', () => {
    const cast = estimateCast({ r: NaN, g: 128, b: 128 });
    assert.equal(cast.measured, false);
    assert.equal(cast.direction, 'unmeasured');
    assert.ok(Number.isNaN(cast.strength));
    const correction = complementaryCorrection(cast);
    assert.equal(correction.overlayColour, null);
    assert.equal(correction.opacity, 0);
    assert.equal(correction.ffmpegFilter, '');
    assert.match(correction.note, /unmeasured/);
  });

  test('negative / over-range channels are corrupt; legit casts unchanged', () => {
    assert.equal(estimateCast({ r: -5, g: 128, b: 128 }).measured, false);
    assert.equal(estimateCast({ r: 300, g: 128, b: 128 }).measured, false);
    assert.equal(estimateCast({ r: Infinity, g: 0, b: 0 }).measured, false);
    const blue = estimateCast({ r: 90, g: 110, b: 190 });
    assert.equal(blue.measured, true);
    assert.equal(blue.direction, 'too_blue');
    assert.ok(complementaryCorrection(blue).opacity > 0);
    // Corrupt opacity cap cannot produce a NaN-opacity filter.
    const capped = complementaryCorrection(blue, { maxOpacity: NaN });
    assert.equal(capped.opacity, 0);
    assert.equal(capped.ffmpegFilter, '');
  });

  test('consistency audit block-flags an unmeasured scene', () => {
    const issues = castConsistencyAudit([
      { r: 120, g: 125, b: 140 },
      { r: NaN, g: 128, b: 128 },
    ]);
    assert.equal(issues.length, 1);
    assert.equal(issues[0].severity, 'block');
    assert.equal(issues[0].sceneIndex, 1);
    assert.match(issues[0].message, /unmeasured/);
    assert.equal(
      castConsistencyAudit([{ r: 120, g: 125, b: 140 }, { r: 118, g: 124, b: 142 }]).length,
      0,
    );
  });
});

describe('defect 5: typeScale', () => {
  test('NaN/Infinity/negative base warns and sizes are NaN', () => {
    for (const basePx of [NaN, Infinity, -48, 0]) {
      const r = deriveTypeScale({ basePx });
      assert.equal(r.measured, false, String(basePx));
      assert.ok(r.warnings.length > 0, String(basePx));
      assert.ok(Number.isNaN(r.sizes.caption));
    }
    const badRatio = deriveTypeScale({ basePx: 48, ratio: NaN });
    assert.equal(badRatio.measured, false);
    assert.ok(badRatio.warnings.some((w) => /ratio/i.test(w)));
    const flat = deriveTypeScale({ basePx: 48, ratio: 1 });
    assert.ok(flat.warnings.some((w) => /<= 1/.test(w)));
    const badWidth = deriveTypeScale({ basePx: 48, safeWidthPx: NaN, titleText: 'hello world' });
    assert.ok(badWidth.warnings.some((w) => /Safe width/.test(w)));
  });

  test('legit scale unchanged; typeScaleSize rejects corrupt inputs', () => {
    const r = deriveTypeScale({ basePx: 48 });
    assert.equal(r.measured, true);
    assert.deepEqual(r.warnings, []);
    assert.equal(r.sizes.hookTitle, 114);
    assert.equal(typeScaleSize(48, 1.333, 2), 85);
    assert.ok(Number.isNaN(typeScaleSize(NaN, 1.333, 2)));
    assert.ok(Number.isNaN(typeScaleSize(48, -1.333, 2)));
    assert.ok(Number.isNaN(typeScaleSize(-48, 1.333, 2)));
  });
});

describe('defect 5: layoutSafeZones + captionRules', () => {
  test('NaN / negative-size rects are flagged, not a clean layout', () => {
    const issues = auditLayoutOverlaps([
      { label: 'title', x: 120, y: 480, w: 600, h: 100 },
      { label: 'caption', x: NaN, y: 900, w: 600, h: 100 },
      { label: 'subtitle', x: 120, y: 1100, w: -50, h: 80 },
    ]);
    assert.equal(issues.length, 2);
    assert.ok(issues.every((i) => i.corrupt));
    assert.match(issues[0].disclosure, /unmeasured for it, not clean/);
    // Legit non-overlapping layout stays clean; real overlap still found.
    assert.equal(auditLayoutOverlaps([
      { label: 'a', x: 0, y: 0, w: 100, h: 100 },
      { label: 'b', x: 200, y: 0, w: 100, h: 100 },
    ]).length, 0);
    assert.equal(auditLayoutOverlaps([
      { label: 'a', x: 0, y: 0, w: 100, h: 100 },
      { label: 'b', x: 50, y: 0, w: 100, h: 100 },
    ]).length, 1);
  });

  test('corrupt frame size and corrupt sequencing geometry are flagged', () => {
    const rect = { label: 'caption', x: 120, y: 900, w: 600, h: 100 };
    assert.ok(coverSafeViolations(rect, NaN, 1920).length > 0);
    assert.deepEqual(coverSafeViolations(rect, 1080, 1920), []);
    const seq = planCardSceneSequencing({
      cardLabel: 'card',
      cardRect: { label: 'card', x: 120, y: 480, w: 600, h: 400 },
      elements: [{ id: 'title', rect: { label: 'title', x: NaN, y: 480, w: 600, h: 100 } }],
    });
    assert.deepEqual(seq.suppressedIds, ['title']);
    assert.match(seq.disclosures.join(' '), /Corrupt layout geometry/);
  });

  test('caption contrast: impossible alpha/background blocks, legit unchanged', () => {
    assert.equal(captionBandContrastRatio(2), 1); // was clamped to perfect 21
    assert.equal(captionBandContrastRatio(-1), 1);
    assert.equal(captionBandContrastRatio(0.58, 5), 1);
    assert.equal(captionBandContrastRatio(NaN), 1);
    assert.equal(captionBandContrastRatio(0.58, NaN), 1);
    assert.ok(captionBandContrastRatio(0.3) < 3);
    assert.ok(captionBandContrastRatio(0.58) >= 4.5);
    assert.ok(captionBandContrastRatio(1, 0.95) > 20);
  });
});

const baseline: CreatorBaseline = {
  measuredDate: '2026-12-05',
  followers: 3,
  carouselPosts: 2,
  reelsPublished: 0,
  views28d: 15,
  sourceNote: 'Typed by creator',
};

function outcome(patch: Partial<PostOutcome>): PostOutcome {
  return {
    id: 'o1', creatorId: 'dead_deeds', title: 'Reel', format: 'reel',
    postedDate: '2026-12-06', source: 'creator_manual_entry',
    views: null, reach: null, saves: null, shares: null, likes: null,
    avgWatchTimeSec: null, skipRatePct: null, followerDelta: null,
    ...patch,
  };
}

describe('defect 6: proofStats', () => {
  test('saves/shares above reach: no resonance, rate withheld not 500%', () => {
    const post = outcome({ views: 120, reach: 100, saves: 5000, shares: 5000, likes: 10 });
    assert.match(interpretPostOutcome(post), /corrupt/);
    assert.doesNotMatch(interpretPostOutcome(post), /strong resonance/);
    const s = computeProofSummary(baseline, [post]);
    assert.equal(s.savesPerReachPct, null);
    assert.equal(s.sendsPerReachPct, null);
    assert.ok(s.warnings.some((w) => /saves/.test(w)));
    assert.match(s.sufficiencyNotice, /Data-quality warning/);
  });

  test('negative watch, skip >100, negative counts/baseline withheld', () => {
    const s = computeProofSummary(
      { ...baseline, followers: -3 },
      [outcome({
        views: 100, reach: 90, saves: 5, shares: 2, likes: -1,
        avgWatchTimeSec: -5, skipRatePct: 250, followerDelta: 0,
      })],
    );
    assert.equal(s.avgWatchTimeSec, null);
    assert.equal(s.avgSkipRatePct, null);
    assert.equal(s.totalLikes, null);
    assert.equal(s.currentFollowersEstimate, null);
    assert.ok(s.warnings.length >= 4);
    assert.match(
      interpretPostOutcome(outcome({ views: 100, reach: 90, skipRatePct: 250 })),
      /corrupt/,
    );
    assert.match(
      interpretPostOutcome(outcome({ views: 100, reach: 90, avgWatchTimeSec: -5 })),
      /corrupt/,
    );
  });

  test('legit numbers unchanged; missing stays missing', () => {
    const s = computeProofSummary(baseline, [outcome({
      views: 180, reach: 150, saves: 12, shares: 8, likes: 20,
      avgWatchTimeSec: 15, skipRatePct: 28, followerDelta: 4,
    })]);
    assert.deepEqual(s.warnings, []);
    assert.equal(s.savesPerReachPct, 8);
    assert.equal(s.currentFollowersEstimate, 7);
    assert.equal(s.avgSkipRatePct, 28);
    const pending = computeProofSummary(baseline, [outcome({})]);
    assert.equal(pending.totalViews, null);
    assert.equal(pending.currentFollowersEstimate, 3);
    assert.match(
      interpretPostOutcome(outcome({
        views: 180, reach: 150, saves: 12, shares: 8, likes: 20,
        avgWatchTimeSec: 15, skipRatePct: 28,
      })),
      /strong resonance/,
    );
  });
});

describe('defect 7: screenplayParser', () => {
  test('binary/control garbage and empty input are rejected', () => {
    assert.throws(() => parseScreenplayFile('x.exe', 'MZ\x90\x00\x03 binary'), /binary|not a script format/);
    assert.throws(() => parseScreenplayFile('script.fountain', '\x01\x02\x03\x04\x05\x06'), /binary/);
    // Batch57: empty/whitespace returns unmeasured, never throws.
    assert.equal(parseScreenplayFile('script.fountain', '').sceneCount, 0);
    assert.equal(parseFountainScript('   \n  ').sceneCount, 0);
    assert.throws(
      () => parseScreenplayFile('notes.docx', 'plain words but wrong format'),
      /not a script format/,
    );
  });

  test('no-scene / no-dialogue parses warn instead of inventing', () => {
    const noScenes = parseFountainScript('# Section only\n\n= A synopsis\n');
    assert.equal(noScenes.sceneCount, 0);
    assert.ok(noScenes.warnings.some((w) => /no scenes/.test(w)));
    const actionOnly = parseFountainScript('INT. ROOM - NIGHT\n\nA desk. A phone. Silence.\n');
    assert.equal(actionOnly.sceneCount, 1);
    assert.ok(actionOnly.warnings.some((w) => /no dialogue/.test(w)));
  });

  test('legit fountain parses with no warnings', () => {
    const parsed = parseFountainScript(
      'Title: Night Desk\nAuthor: Naman\n\nINT. ROOM - NIGHT\n\nA desk.\n\nNAMAN\nBuild for three first.\n',
    );
    assert.equal(parsed.title, 'Night Desk');
    assert.equal(parsed.sceneCount, 1);
    assert.equal(parsed.dialogueCount, 1);
    assert.deepEqual(parsed.warnings, []);
  });
});

describe('defect 8: llmResilience backoff guard', () => {
  test('non-finite inputs use disclosed defaults, never NaN/0', () => {
    for (const ms of [
      computeBackoffMs(NaN, { rng: () => 0 }),
      computeBackoffMs(1, { baseMs: NaN, rng: () => 0 }),
      computeBackoffMs(Infinity, { rng: () => 0 }),
      computeBackoffMs(0, { floorMs: 0, rng: () => 0 }),
      computeBackoffMs(1, { rng: () => NaN }),
      computeBackoffMs(1, { retryAfterSec: NaN, rng: () => 0 }),
      computeBackoffMs(-3, { baseMs: -100, maxMs: 0, floorMs: -1, rng: () => 0 }),
    ]) {
      assert.ok(Number.isFinite(ms), String(ms));
      assert.ok(ms >= BACKOFF_MIN_FLOOR_MS, String(ms));
    }
    const detailed = computeBackoffMsDetailed(NaN, { baseMs: NaN, rng: () => 0 });
    assert.ok(detailed.notes.some((n) => /retryNumber/.test(n)));
    assert.ok(detailed.notes.some((n) => /baseMs/.test(n)));
    assert.equal(detailed.ms, BACKOFF_DEFAULTS.floorMs);
  });

  test('legit backoff behaviour preserved', () => {
    // Full jitter ceiling: retry 1 -> base, retry 3 -> base*4 capped by max.
    assert.equal(computeBackoffMs(1, { rng: () => 1 }), 1000);
    assert.equal(computeBackoffMs(3, { rng: () => 1 }), 4000);
    assert.equal(computeBackoffMs(10, { rng: () => 1 }), 8000);
    assert.equal(computeBackoffMs(1, { rng: () => 0 }), 250);
    // Provider retry-after honoured as a minimum.
    assert.equal(computeBackoffMs(1, { rng: () => 0, retryAfterSec: 5 }), 5000);
  });
});
