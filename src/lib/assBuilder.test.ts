import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  buildAssSubtitleForRun,
  captionLayoutForFrame,
  escapeAssText,
  fitRapidListEndCardText,
  formatAssTimestamp,
  hexToAssColor,
  wrapCaptionLines,
} from './assBuilder';
import {
  RAPID_LIST_DEFAULT_CONFIG,
  buildRapidListRecord,
  type RapidListPoint,
} from './rapidListFormat';

const longCaption = 'index funds for beginners who keep putting it off every single month';
const runWith = (caption: string) =>
  ({
    title: 'Synthetic reflow',
    scenes: [
      {
        sceneNumber: 1,
        // 5s: the fixture line must itself obey the render-path
        // 20 CPS ceiling (20 Dec panel enforcement), geometry
        // assertions below are duration-independent.
        durationSec: 5,
        onScreenCaption: caption,
        voiceoverLine: 'A spoken line that is long enough to need wrapping on smaller frames too.',
        captionAnimation: 'word_stagger',
      },
    ],
  }) as never;

describe('caption layout per export frame', () => {
  test('vertical 1080x1920: batch-19 safe-zone geometry', () => {
    // Measured redesign: audit safe box x 120..888, caption centre
    // 1020 (card zone 480..880 clear above), subtitle centre 1194
    // (zone bottom = safe edge 1248). Old geometry (marginL 76,
    // marginR 128, caption 47%) measured outside the safe zone.
    const l = captionLayoutForFrame({ playResX: 1080, playResY: 1920, baseFontSizePx: 36, uppercase: true });
    assert.equal(l.aspect, 'vertical');
    assert.equal(l.scale, 2);
    assert.equal(l.fontSizePx, 72);
    assert.equal(l.marginL, 120);
    assert.equal(l.marginR, 192);
    assert.equal(l.safeWidthPx, 768);
    assert.equal(l.captionY, 1020);
    assert.equal(l.subtitleY, 1194);
    assert.deepEqual(l.backing, {
      xFrac: 120 / 1080,
      yFrac: (1020 - 128) / 1920,
      wFrac: 768 / 1080,
      hFrac: 256 / 1920,
    });
  });

  test('square 1080x1080: smaller type, symmetric safe margins, lower-middle caption', () => {
    const l = captionLayoutForFrame({ playResX: 1080, playResY: 1080, baseFontSizePx: 36, uppercase: true });
    assert.equal(l.aspect, 'square');
    assert.ok(l.fontSizePx < 72 && l.fontSizePx > 48, `font ${l.fontSizePx}`);
    assert.equal(l.marginL, l.marginR);
    assert.ok(l.captionY > 1080 * 0.5 && l.captionY < 1080 * 0.75);
    assert.ok(l.subtitleY < 1080 * 0.88, 'subtitle stays above bottom safe zone');
    assert.ok(l.safeWidthPx <= 1080 - l.marginL - l.marginR + 1);
  });

  test('landscape 1920x1080: height-sized type, wide wrap, lower-third caption', () => {
    const l = captionLayoutForFrame({ playResX: 1920, playResY: 1080, baseFontSizePx: 36, uppercase: true });
    assert.equal(l.aspect, 'landscape');
    assert.equal(l.fontSizePx, 54);
    assert.ok(l.captionY >= 1080 * 0.6 && l.captionY <= 1080 * 0.75);
    assert.ok(l.subtitleY < 1080 * 0.9);
    const square = captionLayoutForFrame({ playResX: 1080, playResY: 1080, baseFontSizePx: 36, uppercase: true });
    assert.ok(l.maxCharsPerLine > square.maxCharsPerLine, 'landscape wraps wider than square');
  });

  test('extra-margin safe zone widens margins on every frame', () => {
    for (const [w, h] of [[1080, 1920], [1080, 1080], [1920, 1080]] as const) {
      const normal = captionLayoutForFrame({ playResX: w, playResY: h, baseFontSizePx: 32 });
      const extra = captionLayoutForFrame({ playResX: w, playResY: h, baseFontSizePx: 32, extraMargin: true });
      assert.ok(extra.marginL > normal.marginL, `${w}x${h}`);
    }
  });
});

describe('caption wrap', () => {
  test('wraps at word boundaries within the line length', () => {
    const wrapped = wrapCaptionLines(longCaption, 22);
    for (const line of wrapped.split('\n')) assert.ok(line.length <= 22, line);
    assert.equal(wrapped.replace(/\n/g, ' '), longCaption);
  });

  test('short text and empty text are untouched', () => {
    assert.equal(wrapCaptionLines('short hook', 22), 'short hook');
    assert.equal(wrapCaptionLines('  ', 22), '');
  });
});

describe('ASS generation reflows per frame', () => {
  test('square ASS: PlayRes, smaller font, wrapped caption lines', () => {
    const ass = buildAssSubtitleForRun({
      run: runWith(longCaption),
      karaokeStyle: 'bold_pop',
      playResX: 1080,
      playResY: 1080,
    });
    assert.match(ass, /PlayResX: 1080\nPlayResY: 1080/);
    const style = ass.split('\n').find((l) => l.startsWith('Style: MainCap')) ?? '';
    const fontSize = Number(style.split(',')[2]);
    // 20 Dec panel: MainCap shrinks to the 2-line reserve band
    // (was 3 lines), still above the readable floor at this frame.
    assert.ok(fontSize < 72 && fontSize > 40, `MainCap font ${fontSize}`);
    assert.ok(ass.includes('\\N'), 'long caption wraps with ASS line breaks');
  });

  test('landscape ASS: PlayRes 1920x1080, height-sized font, caption in lower third', () => {
    const ass = buildAssSubtitleForRun({
      run: runWith(longCaption),
      karaokeStyle: 'bold_pop',
      playResX: 1920,
      playResY: 1080,
    });
    assert.match(ass, /PlayResX: 1920\nPlayResY: 1080/);
    const style = ass.split('\n').find((l) => l.startsWith('Style: MainCap')) ?? '';
    assert.equal(Number(style.split(',')[2]), 54);
    const pos = ass.match(/\\pos\((\d+),(\d+)\)/);
    assert.ok(pos, 'caption position present');
    const y = Number(pos[2]);
    assert.ok(y >= 1080 * 0.6 && y <= 1080 * 0.75, `caption y ${y}`);
  });

  test('vertical ASS: 72px bold-pop type at the batch-19 safe position', () => {
    const ass = buildAssSubtitleForRun({
      run: runWith('short hook'),
      karaokeStyle: 'bold_pop',
    });
    assert.match(ass, /PlayResX: 1080\nPlayResY: 1920/);
    const style = ass.split('\n').find((l) => l.startsWith('Style: MainCap')) ?? '';
    assert.equal(Number(style.split(',')[2]), 72);
    assert.ok(ass.includes('\\pos(120,1020)'));
  });
});

describe('caption backing band alignment (live-test defect: floating band)', () => {
  test('rapid-list vertical: band centred on the subtitle zone, bottom at the safe edge', () => {
    const l = captionLayoutForFrame({
      playResX: 1080, playResY: 1920, baseFontSizePx: 32, captionMode: 'rapid_list',
    });
    // Batch 19: centre 1194, zone 1140..1248 (was 88% = 1690,
    // inside the bottom platform UI).
    assert.equal(l.subtitleY, 1194);
    const bandTop = l.backing.yFrac * 1920;
    const bandBottom = (l.backing.yFrac + l.backing.hFrac) * 1920;
    // Band contains the subtitle centre and two spoken lines of text.
    assert.ok(bandTop < l.subtitleY && l.subtitleY < bandBottom, `${bandTop}..${bandBottom} vs ${l.subtitleY}`);
    assert.ok(bandBottom - bandTop >= 2 * l.spokenFontSizePx * 1.15);
    // Band bottom exactly at the safe-zone bottom edge (1248).
    assert.ok(Math.abs((l.backing.yFrac + l.backing.hFrac) * 1920 - 1248) < 1,
      `band bottom ${(l.backing.yFrac + l.backing.hFrac) * 1920}`);
    // Band spans exactly the text column.
    assert.equal(Math.round(l.backing.xFrac * 1080), l.marginL);
    assert.equal(Math.round(l.backing.wFrac * 1080), l.safeWidthPx);
  });

  test('rapid-list square/landscape: band still contains the subtitle', () => {
    for (const [w, h] of [[1080, 1080], [1920, 1080]] as const) {
      const l = captionLayoutForFrame({
        playResX: w, playResY: h, baseFontSizePx: 32, captionMode: 'rapid_list',
      });
      const top = l.backing.yFrac * h;
      const bottom = (l.backing.yFrac + l.backing.hFrac) * h;
      assert.ok(top < l.subtitleY && l.subtitleY < bottom, `${w}x${h}: ${top}..${bottom} vs ${l.subtitleY}`);
      assert.ok(bottom <= h, `${w}x${h} band inside frame`);
    }
  });

  test('rapid-list short caption: band shrinks to the text extent, centred on it', () => {
    const base = { playResX: 1080, playResY: 1920, baseFontSizePx: 32, captionMode: 'rapid_list' as const };
    const full = captionLayoutForFrame(base);
    const short = captionLayoutForFrame({ ...base, captionText: 'yes, exactly' });
    // Narrower and shorter than the full-column two-line default.
    assert.ok(short.backing.wFrac < full.backing.wFrac * 0.6, `wFrac ${short.backing.wFrac}`);
    assert.ok(short.backing.hFrac < full.backing.hFrac, 'one line, not two');
    // Still contains the subtitle centre vertically and the text extent
    // horizontally (text is left-anchored at marginL).
    const top = short.backing.yFrac * 1920;
    const bottom = (short.backing.yFrac + short.backing.hFrac) * 1920;
    assert.ok(top < short.subtitleY && short.subtitleY < bottom);
    const bandLeft = short.backing.xFrac * 1080;
    const bandRight = bandLeft + short.backing.wFrac * 1080;
    assert.ok(bandLeft <= short.marginL, `band left ${bandLeft} vs margin ${short.marginL}`);
    assert.ok(bandRight > short.marginL + 100, 'band covers the words');
    assert.ok(bandRight <= 1080, 'band inside frame');
  });

  test('rapid-list long caption: band caps at the text column, height grows with lines', () => {
    const base = { playResX: 1080, playResY: 1920, baseFontSizePx: 32, captionMode: 'rapid_list' as const };
    const long = captionLayoutForFrame({
      ...base,
      captionText:
        'this spoken line is deliberately far too long to fit on one line of the frame at all',
    });
    assert.ok(Math.round(long.backing.wFrac * 1080) <= long.safeWidthPx);
    assert.ok(long.backing.hFrac * 1920 >= 2 * long.spokenFontSizePx * 1.15, 'multi-line height');
    const bottom = (long.backing.yFrac + long.backing.hFrac) * 1920;
    assert.ok(bottom <= 1920, 'band inside frame');
  });

  test('rapid-list empty caption text: minimum band, still in frame', () => {
    const l = captionLayoutForFrame({
      playResX: 1080, playResY: 1920, baseFontSizePx: 32,
      captionMode: 'rapid_list', captionText: '',
    });
    assert.ok(l.backing.wFrac > 0.1 && l.backing.wFrac < 0.5, `wFrac ${l.backing.wFrac}`);
    assert.ok(l.backing.xFrac >= 0 && l.backing.xFrac + l.backing.wFrac <= 1);
  });

  test('standard vertical: band contains the MainCap caption centre', () => {
    const l = captionLayoutForFrame({ playResX: 1080, playResY: 1920, baseFontSizePx: 36, uppercase: true });
    const top = l.backing.yFrac * 1920;
    const bottom = (l.backing.yFrac + l.backing.hFrac) * 1920;
    assert.ok(top < l.captionY && l.captionY < bottom, `${top}..${bottom} vs ${l.captionY}`);
  });
});

describe('rapid-list ASS title re-fit (live-test defect: 4-line title)', () => {
  const points: RapidListPoint[] = Array.from({ length: 7 }, (_, i) => ({
    index: i + 1,
    kind: i === 6 ? ('cta' as const) : ('point' as const),
    spokenLine: i === 6 ? 'You never follow me' : `point ${i + 1} hurts you`,
    label: i === 6 ? 'follow for the fix' : `mistake ${i + 1}`,
    visualQuery: `reaction ${i + 1}`,
  }));

  test('stored pre-fix record (91px title, no display text) renders 2 lines', () => {
    const record = buildRapidListRecord({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleHook: 'Seven reasons your savings lose to inflation.',
      handle: '@creator',
      points,
      cardLaneNote: 'test',
    });
    // Simulate the live-test stored record: fitted-to-3-lines font, no
    // display text/lines fields.
    const oldRecord = {
      ...record,
      layout: {
        ...record.layout,
        title: { x: 76, y: 134, w: 876, h: 314, fontPx: 91 },
      },
    };
    const run = {
      title: 'The Silent Theft of Idle Savings',
      karaokeStyle: 'quiet_11pm',
      rapidList: oldRecord,
      scenes: points.map((pt, i) => ({
        sceneNumber: i + 1,
        durationSec: 1.5,
        onScreenCaption: pt.label,
        voiceoverLine: pt.spokenLine,
      })),
    } as never;
    const ass = buildAssSubtitleForRun({ run, karaokeStyle: 'quiet_11pm' });
    const titleStyle = ass.split('\n').find((l) => l.startsWith('Style: RLTitle')) ?? '';
    const titleFont = Number(titleStyle.split(',')[2]);
    assert.ok(titleFont < 91 && titleFont >= 48, `RLTitle font ${titleFont}`);
    const titleEvent = ass.split('\n').find((l) => l.includes(',RLTitle,')) ?? '';
    assert.ok(titleEvent.includes('7 reasons'), titleEvent);
    // Exactly one ASS line break = 2 rendered lines.
    assert.equal((titleEvent.match(/\\N/g) ?? []).length, 1, titleEvent);
    // Spoken subtitle sits in the batch-19 subtitle zone the band
    // is centred on (x=120 safe margin, centre y=1194).
    assert.ok(ass.includes('\\pos(120,1194)'), 'spoken subtitle in subtitle zone');
  });

  test('end-card CTA wraps inside safe width instead of clipping at frame edges', () => {
    const fit = fitRapidListEndCardText({
      text: 'Follow for smarter habits',
      widthPx: 876,
      preferredFontPx: 85,
    });
    assert.equal(fit.fits, true);
    assert.equal(fit.lines, 2);
    assert.ok(fit.fontPx >= 48 && fit.fontPx <= 85, `font ${fit.fontPx}`);
    for (const line of fit.text.split('\n')) {
      assert.ok(line.length <= fit.charsPerLine, line);
    }

    const ctaPoints = points.map((point, i) =>
      i === points.length - 1 ? { ...point, label: 'Follow for smarter habits' } : point
    );
    const record = buildRapidListRecord({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleHook: '7 reasons savings lose value',
      handle: '@creator',
      points: ctaPoints,
      cardLaneNote: 'test',
    });
    const run = {
      title: 'End card fit',
      karaokeStyle: 'quiet_11pm',
      rapidList: record,
      scenes: ctaPoints.map((pt, i) => ({
        sceneNumber: i + 1,
        durationSec: 1.5,
        onScreenCaption: pt.label,
        voiceoverLine: pt.spokenLine,
      })),
    } as never;
    const ass = buildAssSubtitleForRun({ run, karaokeStyle: 'quiet_11pm' });
    const ctaEvent = ass.split('\n').find((l) => l.includes(',RLEndCta,')) ?? '';
    const headEvent = ass.split('\n').find((l) => l.includes(',RLEndHead,')) ?? '';
    const headY = Number(headEvent.match(/\\pos\(\d+,(\d+)\)/)?.[1]);
    const ctaY = Number(ctaEvent.match(/\\pos\(\d+,(\d+)\)/)?.[1]);
    assert.ok(Number.isFinite(headY) && Number.isFinite(ctaY), `${headEvent} ${ctaEvent}`);
    // Batch-3 geometry: end-card fonts are capped so the CTA fits the
    // safe width (here on one line at the cap) inside its reserved
    // zone — heading and CTA blocks disjoint, CTA clear of the
    // caption zone, heading clear of the list zone.
    const ctaStyle = ass.split('\n').find((l) => l.startsWith('Style: RLEndCta')) ?? '';
    const ctaFont = Number(ctaStyle.split(',')[2]);
    assert.ok(ctaFont >= 40 && ctaFont <= 56, `RLEndCta font ${ctaFont}`);
    const ctaLines = (ctaEvent.match(/\\N/g) ?? []).length + 1;
    for (const line of ctaEvent.split('}').pop()!.split('\\N')) {
      assert.ok(
        line.length * ctaFont * 0.62 <= record.layout.endCard.w + 1,
        `CTA line "${line}" wider than safe width at ${ctaFont}px`
      );
    }
    const headStyle = ass.split('\n').find((l) => l.startsWith('Style: RLEndHead')) ?? '';
    const headFont = Number(headStyle.split(',')[2]);
    assert.ok(
      ctaY - (ctaLines * ctaFont * 1.15) / 2 >= headY + (headFont * 1.15) / 2,
      `heading/CTA blocks overlap: headY ${headY}, ctaY ${ctaY}`
    );
    assert.ok(
      ctaY + (ctaLines * ctaFont * 1.15) / 2 <= record.layout.captionZone!.y,
      `CTA bottom into caption zone (top ${record.layout.captionZone!.y})`
    );
    assert.ok(
      headY - (headFont * 1.15) / 2 >= record.layout.endCard.y,
      'heading above its reserved zone (into the list)'
    );
  });
});

describe('rapid-list end-card overlap defect (batch-2 live test)', () => {
  const longLabel = 'abcdefghij abcdefghij abcdefghij abcdefghij abcdefghij';
  const makePoints = (n: number): RapidListPoint[] =>
    Array.from({ length: n }, (_, i) => ({
      index: i + 1,
      kind: i === n - 1 ? ('cta' as const) : ('point' as const),
      spokenLine: i === n - 1 ? 'you never follow me' : 'idle cash hurts you',
      label:
        i === n - 1
          ? 'follow abcdefghij abcdefghij abcdefghij abcdefghij'
          : longLabel,
      visualQuery: `reaction ${i + 1}`,
    }));
  const makeRun = (record: ReturnType<typeof buildRapidListRecord>) =>
    ({
      title: 'Overlap defect',
      karaokeStyle: 'quiet_11pm',
      rapidList: record,
      scenes: record.points.map((pt, i) => ({
        sceneNumber: i + 1,
        durationSec: 1.5,
        onScreenCaption: pt.label,
        voiceoverLine: pt.spokenLine,
      })),
    }) as never;
  const labelEvents = (ass: string) =>
    ass
      .split('\n')
      .filter((l) => l.includes(',RLLabel,'))
      .map((l) => {
        const m = l.match(/Dialogue: \d+,([\d:.]+),([\d:.]+),RLLabel.*\\pos\((\d+),(\d+)\)/);
        const text = l.split('}').pop() ?? '';
        return { start: m?.[1], end: m?.[2], x: Number(m?.[3]), y: Number(m?.[4]), text, raw: l };
      });

  test('7 points with 3-line labels: label 7 and end card are disjoint in the ASS', () => {
    const record = buildRapidListRecord({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleHook: '7 reasons savings lose value',
      handle: '@creator',
      points: makePoints(7),
      cardLaneNote: 'test',
    });
    const ass = buildAssSubtitleForRun({ run: makeRun(record), karaokeStyle: 'quiet_11pm' });
    const labels = labelEvents(ass);
    const label7 = labels.filter((e) => e.text.startsWith('7.'));
    assert.ok(label7.length > 0, 'label 7 rendered');
    const headEvent = ass.split('\n').find((l) => l.includes(',RLEndHead,')) ?? '';
    const headY = Number(headEvent.match(/\\pos\(\d+,(\d+)\)/)?.[1]);
    // Label 7's block (3 lines at the fitted size) ends above the
    // end-card zone; the heading centre sits inside that zone.
    const label7Bottom = Math.max(...label7.map((e) => e.y)) + record.layout.list.rows[6].h;
    assert.ok(label7Bottom <= record.layout.endCard.y, `label 7 bottom ${label7Bottom} vs end zone ${record.layout.endCard.y}`);
    assert.ok(headY > record.layout.endCard.y && headY < record.layout.captionZone!.y, `headY ${headY}`);
    // Batch 19: the stack lives in y 480..1248, so long labels
    // cap the visible window (disclosed) instead of running into
    // the end card — the latest labels are visible at the end and
    // the cap is at least the 3-row minimum.
    const cap = record.layout.list.visibleRowCap!;
    assert.ok(cap >= 3 && cap < 7, `visible cap ${cap}`);
    for (let i = 7 - cap + 1; i <= 7; i++) {
      assert.ok(
        labels.some((e) => e.text.startsWith(`${i}.`) && e.end === '0:00:10.50'),
        `label ${i} visible at end`
      );
    }
  });

  test('12 points with 3-line labels: oldest labels fade out, window slides, nothing enters the end zone', () => {
    const record = buildRapidListRecord({
      config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount: 12 },
      titleHook: '12 reasons savings lose value',
      handle: '@creator',
      points: makePoints(12),
      cardLaneNote: 'test',
    });
    assert.ok(record.layout.list.visibleRowCap! < 12, 'cap engaged');
    const ass = buildAssSubtitleForRun({ run: makeRun(record), karaokeStyle: 'quiet_11pm' });
    const labels = labelEvents(ass);
    // Label 1 scrolls off before the end; label 12 is there at the end.
    const label1 = labels.filter((e) => e.text.startsWith('1.'));
    assert.ok(label1.length > 0 && label1.every((e) => e.end !== '0:00:18.00'), JSON.stringify(label1));
    assert.ok(labels.some((e) => e.text.startsWith('12.') && e.end === '0:00:18.00'));
    // No label block reaches the end-card zone, at any phase.
    for (const e of labels) {
      const idx = Number(e.text.match(/^(\d+)\./)?.[1]) - 1;
      assert.ok(
        e.y + record.layout.list.rows[idx].h <= record.layout.endCard.y + 1,
        `label ${idx + 1} at y=${e.y} h=${record.layout.list.rows[idx].h} vs end zone ${record.layout.endCard.y}`
      );
      assert.ok(e.y >= record.layout.list.y, `label ${idx + 1} above list zone`);
    }
    // The window really slides: a mid label renders at more than one y.
    const midYs = new Set(labels.filter((e) => e.text.startsWith('6.')).map((e) => e.y));
    assert.ok(midYs.size > 1, `label 6 y positions ${[...midYs]}`);
  });

  test('stored pre-fix record with overlapped layout renders with recomputed disjoint geometry', () => {
    const record = buildRapidListRecord({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleHook: '7 reasons savings lose value',
      handle: '@creator',
      points: makePoints(7),
      cardLaneNote: 'test',
    });
    // Simulate the batch-2 stored layout: end card clamped to 74% over
    // the list, no caption zone / visible cap fields.
    const oldRecord = {
      ...record,
      layout: {
        ...record.layout,
        list: { ...record.layout.list, visibleRowCap: undefined },
        endCard: { ...record.layout.endCard, y: Math.round(1920 * 0.74), h: Math.round(1920 * 0.16) },
        captionZone: undefined,
        fits: undefined,
      },
    };
    const ass = buildAssSubtitleForRun({ run: makeRun(oldRecord as never), karaokeStyle: 'quiet_11pm' });
    const headEvent = ass.split('\n').find((l) => l.includes(',RLEndHead,')) ?? '';
    const headY = Number(headEvent.match(/\\pos\(\d+,(\d+)\)/)?.[1]);
    // Recomputed end zone sits below the list, above the caption zone —
    // not at the stored clamped position.
    assert.ok(headY > record.layout.endCard.y, `headY ${headY} vs recomputed zone ${record.layout.endCard.y}`);
    assert.ok(headY < record.layout.captionZone!.y, `headY ${headY} into caption zone`);
  });

  test('caption band never grows into the end-card zone; long spoken line steps to the floor', () => {
    const l = captionLayoutForFrame({
      playResX: 1080, playResY: 1920, baseFontSizePx: 32, captionMode: 'rapid_list',
      captionText:
        'this spoken line is deliberately far too long to fit on one line of the frame at all and keeps going',
    });
    const bandTop = l.backing.yFrac * 1920;
    // Reserved caption zone top for the batch-19 1080x1920 layout
    // (zone 1140..1248); the band never grows above it into the
    // end-card zone.
    assert.ok(bandTop >= 1140 - 1, `band top ${bandTop}`);
  });
});

describe('batch27 ASS primitive validation (no silent loss/substitution)', () => {
  test('wrapCaptionLines throws on NaN/Infinity/non-positive width instead of dropping the caption', () => {
    // Probed defect: wrapCaptionLines('hello world', NaN) === ''.
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -5]) {
      assert.throws(() => wrapCaptionLines('hello world', bad), /maxCharsPerLine/, String(bad));
    }
    // Finite small/fractional widths still floor; every char survives.
    assert.equal(wrapCaptionLines('hello world', 5).replace(/\n/g, ' '), 'hello world');
    assert.ok(wrapCaptionLines('hello world again', 8.9).split('\n').every((l) => l.length <= 8));
    assert.equal(wrapCaptionLines('  ', 22), '');
  });

  test('captionLayoutForFrame throws on corrupt geometry instead of NaN chars-per-line', () => {
    assert.throws(
      () => captionLayoutForFrame({ playResX: Number.NaN, playResY: 1920, baseFontSizePx: 36 }),
      /playResX/
    );
    assert.throws(
      () => captionLayoutForFrame({ playResX: 1080, playResY: 1920, baseFontSizePx: Number.NaN }),
      /baseFontSizePx/
    );
    assert.throws(
      () => captionLayoutForFrame({ playResX: 1080, playResY: 0, baseFontSizePx: 36 }),
      /playResY/
    );
  });

  test('hexToAssColor validates colour and alpha instead of substituting white / invalid ASS', () => {
    assert.equal(hexToAssColor('#FF8000'), '&H000080FF&');
    assert.equal(hexToAssColor('#ff8000', '44'), '&H440080FF&');
    // Probed defects: 'red' -> &H00FFFFFF&, alpha 'ZZ' -> &HZZFFFFFF&.
    for (const bad of ['red', 'FF8000', '#FF80', '#GGGGGG', '', '#FF80000']) {
      assert.throws(() => hexToAssColor(bad), /#RRGGBB/, bad);
    }
    for (const badAlpha of ['ZZ', '0', '000', '', 'GG']) {
      assert.throws(() => hexToAssColor('#FF8000', badAlpha), /alpha/, badAlpha);
    }
  });

  test('formatAssTimestamp throws on corrupt timing instead of emitting 0:00:00.00', () => {
    assert.equal(formatAssTimestamp(0), '0:00:00.00');
    assert.equal(formatAssTimestamp(59.9996), '0:01:00.00');
    assert.equal(formatAssTimestamp(3661.5), '1:01:01.50');
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -5, -0.01]) {
      assert.throws(() => formatAssTimestamp(bad), /seconds/, String(bad));
    }
  });
});

describe('batch47A ASS sensitive block, degrade and bounds', () => {
  test('sensitive caption/voice/title block before ASS emission, value never echoed', () => {
    const cases: Array<[string, never]> = [
      ['caption', runWith('call 12345 67890 today')],
      ['voice', {
        title: 'Synthetic',
        scenes: [{
          sceneNumber: 1, durationSec: 3,
          onScreenCaption: 'a calm ordinary line',
          voiceoverLine: 'mail fake@example.com for the sheet',
          captionAnimation: 'word_stagger',
        }],
      } as never],
      ['title', {
        title: 'call 12345 67890',
        scenes: [{
          sceneNumber: 1, durationSec: 3,
          onScreenCaption: 'a calm ordinary line',
          voiceoverLine: 'a calm spoken line',
          captionAnimation: 'word_stagger',
        }],
      } as never],
    ];
    for (const [label, run] of cases) {
      assert.throws(
        () => buildAssSubtitleForRun({ run, karaokeStyle: 'bold_pop' }),
        (err: Error) =>
          /sensitive identifier/.test(err.message) &&
          !err.message.includes('12345') &&
          !err.message.includes('fake@example.com'),
        label
      );
    }
    // Count-up can no longer morph a phone-shaped caption either:
    // it blocks whole instead of emitting invented numbers.
    assert.throws(
      () =>
        buildAssSubtitleForRun({
          run: runWith('call 12345 67890 today'),
          karaokeStyle: 'bold_pop',
          captionAnimationOverride: 'number_count_up',
        }),
      /sensitive identifier/
    );
  });

  test('garbage karaokeStyle and null params degrade, never throw', () => {
    assert.equal(buildAssSubtitleForRun(null as never), '');
    assert.equal(buildAssSubtitleForRun({ run: null } as never), '');
    const ass = buildAssSubtitleForRun({
      run: runWith('short hook'),
      karaokeStyle: 'banana' as never,
    });
    assert.ok(ass.includes('Dialogue:'), 'valid ASS still emitted');
    assert.match(ass, /; karaokeStyle "banana" unknown/);
  });

  test('geometry bounded: billion-pixel frame and huge font throw named', () => {
    assert.throws(
      () => captionLayoutForFrame({ playResX: 1e9, playResY: 1e9, baseFontSizePx: 36 }),
      /playResX must be an integer in 16\.\.7680/
    );
    assert.throws(
      () => captionLayoutForFrame({ playResX: 1080, playResY: 1920, baseFontSizePx: 1e6 }),
      /baseFontSizePx must be in 8\.\.200/
    );
    assert.throws(
      () => captionLayoutForFrame({ playResX: 1080.5, playResY: 1920, baseFontSizePx: 36 }),
      /playResX/
    );
    assert.throws(
      () =>
        captionLayoutForFrame({
          playResX: 1080, playResY: 1920, baseFontSizePx: 36,
          captionMode: 'banana' as never,
        }),
      /captionMode "banana" unknown/
    );
    assert.throws(
      () =>
        buildAssSubtitleForRun({
          run: runWith('short hook'),
          karaokeStyle: 'bold_pop',
          playResX: 1e9,
          playResY: 1e9,
        }),
      /playResX/
    );
    // Exact booleans: "false" the string never widens margins.
    const normal = captionLayoutForFrame({ playResX: 1080, playResY: 1920, baseFontSizePx: 32 });
    const stringFalse = captionLayoutForFrame({
      playResX: 1080, playResY: 1920, baseFontSizePx: 32,
      extraMargin: 'false' as never,
    });
    assert.equal(stringFalse.marginL, normal.marginL);
  });

  test('escapeAssText strips tag characters U+E0000-U+E007F', () => {
    const escaped = escapeAssText('rent\u{E0001}5000\u{E007F}');
    assert.equal(escaped, 'rent5000');
    assert.ok(!/[\u{E0000}-\u{E007F}]/u.test(escaped));
  });

  test('scenes bounded at 30, wordMarks bounded, unknown animation named not rendered', () => {
    const scene = {
      sceneNumber: 1, durationSec: 3,
      onScreenCaption: 'a calm ordinary line',
      voiceoverLine: 'a calm spoken line',
      captionAnimation: 'word_stagger',
    };
    assert.throws(
      () =>
        buildAssSubtitleForRun({
          run: { title: 'Synthetic', scenes: Array.from({ length: 31 }, () => scene) } as never,
          karaokeStyle: 'bold_pop',
        }),
      /31 scenes over the 30-scene bound/
    );
    const marks = Array.from({ length: 5000 }, (_, i) => ({
      word: 'calm', startSec: i * 0.001, endSec: i * 0.001 + 0.0005,
    }));
    const ass = buildAssSubtitleForRun({
      run: runWith('a calm ordinary line'),
      karaokeStyle: 'bold_pop',
      wordMarks: marks as never,
    });
    assert.ok(ass.includes('Dialogue:'));
    const unknown = buildAssSubtitleForRun({
      run: runWith('short hook'),
      karaokeStyle: 'bold_pop',
      captionAnimationOverride: 'banana' as never,
    });
    assert.match(unknown, /; captionAnimationOverride "banana" unknown/);
    assert.ok(unknown.includes('Dialogue:'), 'theme default renders instead');
  });

  test('number_count_up ASS holds the supplied figure verbatim, one event', () => {
    const ass = buildAssSubtitleForRun({
      run: runWith('rent is 5000'),
      karaokeStyle: 'bold_pop',
      captionAnimationOverride: 'number_count_up',
    });
    const figureEvents = ass
      .split('\n')
      .filter((l) => l.startsWith('Dialogue:') && l.includes('5000'));
    assert.equal(figureEvents.length, 1, figureEvents.join('\n'));
    assert.ok(!ass.includes('750'), 'no invented intermediate figure');
  });
});
