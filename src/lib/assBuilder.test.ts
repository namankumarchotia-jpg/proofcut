import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  buildAssSubtitleForRun,
  captionLayoutForFrame,
  fitRapidListEndCardText,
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
        durationSec: 3,
        onScreenCaption: caption,
        voiceoverLine: 'A spoken line that is long enough to need wrapping on smaller frames too.',
        captionAnimation: 'word_stagger',
      },
    ],
  }) as never;

describe('caption layout per export frame', () => {
  test('vertical 1080x1920 keeps the original geometry', () => {
    const l = captionLayoutForFrame({ playResX: 1080, playResY: 1920, baseFontSizePx: 36, uppercase: true });
    assert.equal(l.aspect, 'vertical');
    assert.equal(l.scale, 2);
    assert.equal(l.fontSizePx, 72);
    assert.equal(l.marginL, 76);
    assert.equal(l.marginR, 128);
    assert.equal(l.captionY, Math.round(1920 * 0.47));
    assert.deepEqual(l.backing, { xFrac: 0.04, yFrac: 0.395, wFrac: 0.82, hFrac: 0.17 });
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
    assert.ok(fontSize < 72 && fontSize > 48, `MainCap font ${fontSize}`);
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

  test('vertical ASS unchanged: 72px bold-pop type at the original position', () => {
    const ass = buildAssSubtitleForRun({
      run: runWith('short hook'),
      karaokeStyle: 'bold_pop',
    });
    assert.match(ass, /PlayResX: 1080\nPlayResY: 1920/);
    const style = ass.split('\n').find((l) => l.startsWith('Style: MainCap')) ?? '';
    assert.equal(Number(style.split(',')[2]), 72);
    assert.ok(ass.includes(`\\pos(76,${Math.round(1920 * 0.47)})`));
  });
});

describe('caption backing band alignment (live-test defect: floating band)', () => {
  test('rapid-list vertical: band centred on the spoken subtitle at 88%, not mid-frame', () => {
    const l = captionLayoutForFrame({
      playResX: 1080, playResY: 1920, baseFontSizePx: 32, captionMode: 'rapid_list',
    });
    assert.equal(l.subtitleY, Math.round(1920 * 0.88));
    const bandTop = l.backing.yFrac * 1920;
    const bandBottom = (l.backing.yFrac + l.backing.hFrac) * 1920;
    // Band contains the subtitle centre and two spoken lines of text.
    assert.ok(bandTop < l.subtitleY && l.subtitleY < bandBottom, `${bandTop}..${bandBottom} vs ${l.subtitleY}`);
    assert.ok(bandBottom - bandTop >= 2 * l.spokenFontSizePx * 1.15);
    // Nowhere near the old floating mid-frame band (39.5%..56.5%).
    assert.ok(l.backing.yFrac > 0.8, `yFrac ${l.backing.yFrac}`);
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
    // Spoken subtitle sits at the 88% position the band is centred on.
    assert.ok(ass.includes(`\\pos(76,${Math.round(1920 * 0.88)})`), 'spoken subtitle at 88%');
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
    assert.equal((ctaEvent.match(/\\N/g) ?? []).length, 1, ctaEvent);
    const headEvent = ass.split('\n').find((l) => l.includes(',RLEndHead,')) ?? '';
    const headY = Number(headEvent.match(/\\pos\(\d+,(\d+)\)/)?.[1]);
    const ctaY = Number(ctaEvent.match(/\\pos\(\d+,(\d+)\)/)?.[1]);
    assert.ok(Number.isFinite(headY) && Number.isFinite(ctaY), `${headEvent} ${ctaEvent}`);
    // One-line handle + gap + half the two-line CTA block: no overlap.
    assert.ok(ctaY - headY >= 160, `headY ${headY}, ctaY ${ctaY}`);
  });
});
