import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  buildAssSubtitleForRun,
  captionLayoutForFrame,
  wrapCaptionLines,
} from './assBuilder';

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
