import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  arcCaptionChunks,
  canvasCaptionColumn,
  fitCanvasCaptionLines,
  karaokeHighlightState,
  usableAlignedTimings,
  wrapCanvasText,
} from './canvasEffectsRenderer';
import {
  COVER_BAND,
  TEXT_SAFE_INSETS,
  auditLayoutOverlaps,
  coverSafeTextBox,
  coverSafeViolations,
  planCardSceneSequencing,
  requireLayoutBox,
  safeTextBox,
  subtractTimeWindows,
  transientCaptionClipBox,
} from './layoutSafeZones';

// Batch 47 owner fixes for batch46 hunt items 6-7, at source:
// canvas wrap/fit/arc validation + probed measure, karaoke
// timings sorted/non-overlapping/positive-span, garbage preset
// named; layout insets/band frozen, bounded frame/lists, rect
// labels validated and never echoed sensitive, duplicate
// ids/labels rejected, requireLayoutBox revalidates.

const ctxAt = (px: number) =>
  ({ measureText: (s: string) => ({ width: s.length * px * 0.55 }) }) as never;

describe('batch47 canvasEffectsRenderer owner fix (hunt item 6)', () => {
  it('wrap validates maxWidth and probes the measure finite', () => {
    assert.throws(() => wrapCanvasText(ctxAt(20), 'hello world', 0), /maxWidth/);
    assert.throws(() => wrapCanvasText(ctxAt(20), 'hello world', NaN), /maxWidth/);
    assert.throws(() => wrapCanvasText(ctxAt(20), 'hello world', 1e9), /maxWidth/);
    // Narrower than one glyph: named, never shredded to letters.
    assert.throws(() => wrapCanvasText(ctxAt(20), 'hello world', 5), /narrower than one glyph/);
    assert.throws(
      () => wrapCanvasText({ measureText: () => ({ width: NaN }) } as never, 'hello world again', 50),
      /measure probe/,
    );
    assert.throws(() => wrapCanvasText(null as never, 'hello', 100), /measure/);
    assert.throws(() => wrapCanvasText(ctxAt(20), null as never, 100), /text corrupt/);
    // Legit wrap unchanged: every word preserved, width respected.
    const lines = wrapCanvasText(ctxAt(20), 'stall rent paid today', 110);
    assert.equal(lines.join(' '), 'stall rent paid today');
    assert.deepEqual(wrapCanvasText(ctxAt(20), '   ', 110), []);
  });

  it('fit validates font/budget/measure, never fits at NaN', () => {
    const measure = (px: number) => (s: string) => s.length * px * 0.55;
    assert.throws(() => fitCanvasCaptionLines({
      text: 'hello world', maxWidth: NaN, baseFontPx: NaN, maxLines: 0,
      measureAt: () => () => NaN,
    }), /maxWidth|baseFontPx|maxLines/);
    assert.throws(() => fitCanvasCaptionLines({
      text: 'hello world', maxWidth: 200, baseFontPx: NaN, maxLines: 3,
      measureAt: measure,
    }), /baseFontPx/);
    assert.throws(() => fitCanvasCaptionLines({
      text: 'hello world', maxWidth: 200, baseFontPx: 34, maxLines: 0,
      measureAt: measure,
    }), /maxLines/);
    assert.throws(() => fitCanvasCaptionLines({
      text: 'hello world', maxWidth: 200, baseFontPx: 34, maxLines: 3,
      measureAt: () => () => NaN,
    }), /measure probe/);
    const fitted = fitCanvasCaptionLines({
      text: 'stall rent paid today', maxWidth: 200, baseFontPx: 34,
      maxLines: 3, measureAt: measure,
    });
    assert.ok(Number.isFinite(fitted.fontPx));
    assert.equal(fitted.lines.join(' '), 'stall rent paid today');
  });

  it('arc validates maxChars, never drops all text', () => {
    assert.throws(() => arcCaptionChunks('hello world again', NaN), /maxChars/);
    assert.throws(() => arcCaptionChunks('hello world again', 0), /maxChars/);
    assert.throws(() => arcCaptionChunks('hello world again', 12.5), /maxChars/);
    assert.throws(() => arcCaptionChunks(null as never, 38), /text corrupt/);
    assert.deepEqual(arcCaptionChunks('stall rent paid', 38), ['stall rent paid']);
    assert.equal(
      arcCaptionChunks('stall rent paid today again', 12).join(' '),
      'stall rent paid today again',
    );
  });

  it('karaoke timings sorted/non-overlapping/positive-span', () => {
    const good = [
      { startSec: 0.5, endSec: 0.9 },
      { startSec: 1.8, endSec: 2.2 },
    ];
    assert.equal(karaokeHighlightState(good, 1.3).currentIdx, 0);
    assert.equal(karaokeHighlightState(good, 1.3).inPauseGap, true);
    assert.equal(karaokeHighlightState([], 1).currentIdx, -1);
    assert.throws(() => karaokeHighlightState([
      { startSec: 5, endSec: 6 }, { startSec: 0, endSec: 1 },
    ], 0.5), /unsorted\/overlapping/);
    assert.throws(() => karaokeHighlightState([
      { startSec: 0, endSec: 2 }, { startSec: 1, endSec: 3 },
    ], 0.5), /unsorted\/overlapping/);
    assert.throws(() => karaokeHighlightState([
      { startSec: 1, endSec: 1 },
    ], 1), /zero-span/);
    assert.throws(() => karaokeHighlightState([
      { startSec: 2, endSec: 1 },
    ], 1), /inverted\/zero-span/);
    assert.throws(() => karaokeHighlightState(null as never, 1), /not an array/);
  });

  it('usableAlignedTimings rejects zero-span/overlap duplicates', () => {
    assert.ok(usableAlignedTimings([
      { word: 'rent', index: 0, startSec: 0, endSec: 1 },
      { word: 'paid', index: 1, startSec: 1, endSec: 2 },
    ] as never, 'rent paid'));
    assert.equal(usableAlignedTimings([
      { word: 'rent', index: 0, startSec: 1, endSec: 1 },
      { word: 'paid', index: 1, startSec: 1, endSec: 1 },
    ] as never, 'rent paid'), null);
    assert.equal(usableAlignedTimings([
      { word: 'rent', index: 0, startSec: 0, endSec: 2 },
      { word: 'paid', index: 1, startSec: 1, endSec: 3 },
    ] as never, 'rent paid'), null);
    assert.equal(usableAlignedTimings(null as never, 'rent paid'), null);
  });

  it('garbage safe-zone preset is named, never defaulted', () => {
    // Batch 61 flip (batch60 hunt #4): preset error no longer echoes
    // the rejected value (a phone-shaped preset leaked verbatim).
    assert.throws(
      () => canvasCaptionColumn('banana' as never),
      /unknown safe-zone preset/,
    );
    assert.deepEqual(canvasCaptionColumn('instagram_reels_standard'),
      { leftPad: 60, safeMaxW: 384 });
    assert.deepEqual(canvasCaptionColumn('extra_margin_night'),
      { leftPad: 72, safeMaxW: 372 });
  });
});

describe('batch47 layoutSafeZones owner fix (hunt item 7)', () => {
  it('insets and cover band are frozen', () => {
    assert.ok(Object.isFrozen(TEXT_SAFE_INSETS));
    assert.ok(Object.isFrozen(COVER_BAND));
    assert.throws(() => {
      (TEXT_SAFE_INSETS as { left: number }).left = 0;
    }, TypeError);
    assert.equal(TEXT_SAFE_INSETS.left, 120);
    assert.equal(COVER_BAND.top, 480);
  });

  it('frame sizes are bounded integers', () => {
    assert.equal(safeTextBox(1e9, 1e9), null);
    assert.equal(safeTextBox(1080.5, 1920), null);
    assert.equal(safeTextBox(8, 1920), null);
    assert.deepEqual(coverSafeTextBox(1080, 1920),
      { x: 120, y: 480, w: 768, h: 768, right: 888, bottom: 1248 });
    assert.equal(transientCaptionClipBox({
      frameW: 1e9, frameH: 1920, marginL: 120, marginR: 192, vertical: true,
    }), null);
    assert.deepEqual(transientCaptionClipBox({
      frameW: 1080, frameH: 1920, marginL: 120, marginR: 192, vertical: true,
    }), { x1: 120, y1: 480, x2: 888, y2: 1248 });
  });

  it('rect labels validated, sensitive never echoed, lists bounded', () => {
    const sensitive = auditLayoutOverlaps([
      { label: 'call 9876543210', x: NaN, y: 0, w: 10, h: 10 },
    ]);
    assert.equal(sensitive[0].corrupt, true);
    assert.ok(!sensitive[0].disclosure.includes('9876543210'));
    assert.ok(!sensitive[0].a.includes('9876543210'));
    // Sensitive label with sane geometry is still corrupt/unmeasured.
    assert.equal(auditLayoutOverlaps([
      { label: 'otp 123456', x: 0, y: 0, w: 10, h: 10 },
    ])[0].corrupt, true);
    const violations = coverSafeViolations(
      { label: 'call 9876543210', x: 0, y: 0, w: 10, h: 10 }, 1080, 1920,
    );
    assert.ok(violations.length > 0);
    assert.ok(!violations.join(' ').includes('9876543210'));
    const many = Array.from({ length: 101 }, (_, i) => (
      { label: `rect ${i}`, x: 0, y: i * 20, w: 10, h: 10 }
    ));
    const bounded = auditLayoutOverlaps(many);
    assert.equal(bounded.length, 1);
    assert.equal(bounded[0].corrupt, true);
    assert.match(bounded[0].disclosure, /over 100/);
    assert.equal(auditLayoutOverlaps(null as never)[0].corrupt, true);
    // Legit audit unchanged.
    assert.deepEqual(auditLayoutOverlaps([
      { label: 'title', x: 120, y: 500, w: 200, h: 80 },
      { label: 'caption', x: 120, y: 900, w: 200, h: 80 },
    ]), []);
  });

  it('duplicate rect labels flagged in the audit', () => {
    const dup = auditLayoutOverlaps([
      { label: 'title', x: 0, y: 0, w: 100, h: 100 },
      { label: 'title', x: 500, y: 500, w: 10, h: 10 },
    ]);
    assert.equal(dup.length, 2);
    assert.ok(dup.every((o) => o.corrupt));
    assert.match(dup[0].disclosure, /duplicated/);
  });

  it('sequencing rejects duplicate ids/labels, suppresses all', () => {
    const card = { label: 'card', x: 120, y: 480, w: 700, h: 300 };
    const legit = planCardSceneSequencing({
      cardLabel: 'card', cardRect: card,
      elements: [
        { id: 'title', rect: { label: 'title', x: 120, y: 480, w: 700, h: 90 } },
        { id: 'subtitle', rect: { label: 'subtitle', x: 120, y: 1140, w: 700, h: 90 } },
      ],
    });
    assert.deepEqual(legit.suppressedIds, ['title']);
    const dupId = planCardSceneSequencing({
      cardLabel: 'card', cardRect: card,
      elements: [
        { id: 'a', rect: { label: 'title', x: 120, y: 900, w: 10, h: 10 } },
        { id: 'a', rect: { label: 'other', x: 120, y: 1000, w: 10, h: 10 } },
      ],
    });
    assert.deepEqual(dupId.suppressedIds, ['a']);
    assert.match(dupId.disclosures.join(' '), /duplicate element id "a"/);
    const dupLabel = planCardSceneSequencing({
      cardLabel: 'card', cardRect: card,
      elements: [
        { id: 'a', rect: { label: 'card', x: 120, y: 900, w: 10, h: 10 } },
        { id: 'b', rect: { label: 'subtitle', x: 120, y: 1000, w: 10, h: 10 } },
      ],
    });
    assert.deepEqual([...dupLabel.suppressedIds].sort(), ['a', 'b']);
    assert.match(dupLabel.disclosures.join(' '), /collides/);
    const sensitive = planCardSceneSequencing({
      cardLabel: 'call 9876543210', cardRect: card,
      elements: [
        { id: 'a', rect: { label: 'title', x: 120, y: 900, w: 10, h: 10 } },
      ],
    });
    assert.deepEqual(sensitive.suppressedIds, ['a']);
    assert.ok(!sensitive.disclosures.join(' ').includes('9876543210'));
  });

  it('requireLayoutBox revalidates the box', () => {
    assert.throws(
      () => requireLayoutBox({ x: NaN, y: 0, w: -5, h: 0, right: -5, bottom: 0 }, 'ctx'),
      /unmeasured/,
    );
    assert.throws(
      () => requireLayoutBox(
        { x: 0, y: 0, w: 100, h: 100, right: 999, bottom: 100 }, 'ctx',
      ),
      /forged box/,
    );
    assert.throws(() => requireLayoutBox(null, 'ctx'), /unmeasured/);
    const box = coverSafeTextBox(1080, 1920);
    assert.equal(requireLayoutBox(box, 'ctx'), box);
  });

  it('subtractTimeWindows bounded, fail-closed', () => {
    assert.deepEqual(subtractTimeWindows(0, 10, [{ startSec: 2, endSec: 4 }]),
      [{ startSec: 0, endSec: 2 }, { startSec: 4, endSec: 10 }]);
    assert.deepEqual(subtractTimeWindows(0, 1e12, [{ startSec: 5, endSec: 6 }]), []);
    assert.deepEqual(subtractTimeWindows(-1, 10, []), []);
    assert.deepEqual(
      subtractTimeWindows(0, 10, Array.from({ length: 201 }, () => (
        { startSec: 1, endSec: 2 }
      ))),
      [],
    );
    assert.deepEqual(subtractTimeWindows(0, 10, [{ startSec: 5, endSec: 1e12 }]), []);
  });
});
