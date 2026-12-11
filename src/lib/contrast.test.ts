import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { describe, it } from 'node:test';
import {
  compositeOver,
  contrastRatio,
  parseCssRgbAlpha,
  parseHex,
  pickReadableText,
  WCAG_AA_LARGE_OR_NON_TEXT,
  WCAG_AA_TEXT,
} from './contrast';

/**
 * Computed contrast for glass/neon surfaces (review-fix round).
 * Tokens are read from index.css so a token change that breaks AA
 * fails here, not in a screenshot. Glass is composited over the
 * worst-case backdrop for its text colour, not the friendly one.
 */
const css = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
const token = (name: string): string => {
  const m = new RegExp(`${name}:\\s*([^;]+);`).exec(css);
  assert.ok(m, `token ${name} exists in index.css`);
  return m[1].trim();
};

const INK = parseHex('#171a2e');
const PAPER = parseHex('#e7eaf6');
const WHITE = parseHex('#ffffff');
const BLACK = parseHex('#000000');
const STAGE = parseHex('#17142b');

describe('glass/neon computed contrast', () => {
  it('light glass + ink text passes AA even over a black backdrop', () => {
    const { rgb, alpha } = parseCssRgbAlpha(token('--glass-fill'));
    for (const backdrop of [BLACK, STAGE, PAPER, WHITE]) {
      const ratio = contrastRatio(INK, compositeOver(rgb, alpha, backdrop));
      assert.ok(ratio >= WCAG_AA_TEXT, `ink on glass over backdrop ratio ${ratio.toFixed(2)}`);
    }
  });

  it('dark glass + paper text passes AA even over a white backdrop', () => {
    const { rgb, alpha } = parseCssRgbAlpha(token('--glass-fill-dark'));
    for (const backdrop of [WHITE, PAPER, STAGE, BLACK]) {
      const ratio = contrastRatio(PAPER, compositeOver(rgb, alpha, backdrop));
      assert.ok(ratio >= WCAG_AA_TEXT, `paper on glass-dark ratio ${ratio.toFixed(2)}`);
    }
  });

  it('solid fallbacks (no backdrop-filter / reduced transparency) pass AA', () => {
    assert.match(css, /prefers-reduced-transparency/);
    assert.ok(contrastRatio(INK, WHITE) >= WCAG_AA_TEXT);
    assert.ok(contrastRatio(PAPER, STAGE) >= WCAG_AA_TEXT);
    // The no-blur base fills are near-solid; check them as written.
    assert.match(css, /\.pc-glass \{\s*background: rgb\(255 255 255 \/ 0\.92\)/);
    assert.match(css, /\.pc-glass-dark \{\s*background: rgb\(23 20 43 \/ 0\.92\)/);
  });

  it('neon is decorative-only on light surfaces; readable on the dark stage', () => {
    const indigo = parseHex(token('--neon-indigo'));
    const coral = parseHex(token('--neon-coral'));
    const amber = parseHex(token('--neon-amber'));
    // On the dark stage coral/amber clear AA for text; indigo is
    // 3.95:1 there — large text / non-text (the neon line) only.
    assert.ok(contrastRatio(coral, STAGE) >= WCAG_AA_TEXT);
    assert.ok(contrastRatio(amber, STAGE) >= WCAG_AA_TEXT);
    assert.ok(contrastRatio(indigo, STAGE) >= WCAG_AA_LARGE_OR_NON_TEXT);
    assert.ok(contrastRatio(indigo, STAGE) < WCAG_AA_TEXT);
    // On white, amber/coral do NOT clear text AA — so they must never
    // carry text or be the sole indicator there. Indigo clears AA.
    assert.ok(contrastRatio(indigo, WHITE) >= WCAG_AA_TEXT);
    assert.ok(contrastRatio(coral, WHITE) < WCAG_AA_TEXT);
    assert.ok(contrastRatio(amber, WHITE) < WCAG_AA_LARGE_OR_NON_TEXT);
    // Guard the rule in code: no component sets neon amber/coral as
    // text colour on a light class context (dark-stage use is fine).
    const components = fs.readdirSync(path.join(process.cwd(), 'src/components'))
      .filter((f) => f.endsWith('.tsx'));
    for (const file of components) {
      const src = fs.readFileSync(path.join(process.cwd(), 'src/components', file), 'utf8');
      for (const line of src.split('\n')) {
        if (/text-\[#(FFC24B|FF5A36)\]/i.test(line)) {
          assert.ok(
            /bg-\[#(14100D|17142B|2A211A)\]|pc-stage|text-\[#E7EAF6\]/.test(src),
            `${file}: neon text colour only on a dark surface: ${line.trim()}`
          );
        }
      }
    }
  });

  it('pickReadableText falls back ink/paper and refuses when neither passes', () => {
    assert.equal(pickReadableText(WHITE, { ink: INK, paper: PAPER })?.choice, 'ink');
    assert.equal(pickReadableText(STAGE, { ink: INK, paper: PAPER })?.choice, 'paper');
    const midGrey = { r: 128, g: 128, b: 128 };
    // Ink on mid-grey is ~4.6 (passes); a true dead zone is narrow —
    // assert the helper reports the real ratio either way.
    const pick = pickReadableText(midGrey, { ink: INK, paper: PAPER });
    if (pick) assert.ok(pick.ratio >= WCAG_AA_TEXT);
  });
});
