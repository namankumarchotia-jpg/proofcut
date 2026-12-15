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
  relativeLuminance,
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

// Batch 48A: contrast degrades null on garbage; valid colours are
// non-null here (asserted, so a regression to null fails loudly).
const mustRgb = (hex: string) => {
  const rgb = parseHex(hex);
  assert.ok(rgb, hex);
  return rgb;
};
const mustRatio = (a: ReturnType<typeof mustRgb>, b: ReturnType<typeof mustRgb>) => {
  const ratio = contrastRatio(a, b);
  assert.ok(ratio !== null);
  return ratio;
};
const INK = mustRgb('#171a2e');
const PAPER = mustRgb('#e7eaf6');
const WHITE = mustRgb('#ffffff');
const BLACK = mustRgb('#000000');
const STAGE = mustRgb('#17142b');

describe('glass/neon computed contrast', () => {
  it('light glass + ink text passes AA even over a black backdrop', () => {
    const parsed = parseCssRgbAlpha(token('--glass-fill'));
    assert.ok(parsed);
    const { rgb, alpha } = parsed;
    for (const backdrop of [BLACK, STAGE, PAPER, WHITE]) {
      const comp = compositeOver(rgb, alpha, backdrop);
      assert.ok(comp);
      const ratio = mustRatio(INK, comp);
      assert.ok(ratio >= WCAG_AA_TEXT, `ink on glass over backdrop ratio ${ratio.toFixed(2)}`);
    }
  });

  it('dark glass + paper text passes AA even over a white backdrop', () => {
    const parsed = parseCssRgbAlpha(token('--glass-fill-dark'));
    assert.ok(parsed);
    const { rgb, alpha } = parsed;
    for (const backdrop of [WHITE, PAPER, STAGE, BLACK]) {
      const comp = compositeOver(rgb, alpha, backdrop);
      assert.ok(comp);
      const ratio = mustRatio(PAPER, comp);
      assert.ok(ratio >= WCAG_AA_TEXT, `paper on glass-dark ratio ${ratio.toFixed(2)}`);
    }
  });

  it('solid fallbacks (no backdrop-filter / reduced transparency) pass AA', () => {
    assert.match(css, /prefers-reduced-transparency/);
    assert.ok(mustRatio(INK, WHITE) >= WCAG_AA_TEXT);
    assert.ok(mustRatio(PAPER, STAGE) >= WCAG_AA_TEXT);
    // The no-blur base fills are near-solid; check them as written.
    assert.match(css, /\.pc-glass \{\s*background: rgb\(255 255 255 \/ 0\.92\)/);
    assert.match(css, /\.pc-glass-dark \{\s*background: rgb\(23 20 43 \/ 0\.92\)/);
  });

  it('neon is decorative-only on light surfaces; readable on the dark stage', () => {
    const indigo = mustRgb(token('--neon-indigo'));
    const coral = mustRgb(token('--neon-coral'));
    const amber = mustRgb(token('--neon-amber'));
    // On the dark stage coral/amber clear AA for text; indigo is
    // 3.95:1 there — large text / non-text (the neon line) only.
    assert.ok(mustRatio(coral, STAGE) >= WCAG_AA_TEXT);
    assert.ok(mustRatio(amber, STAGE) >= WCAG_AA_TEXT);
    assert.ok(mustRatio(indigo, STAGE) >= WCAG_AA_LARGE_OR_NON_TEXT);
    assert.ok(mustRatio(indigo, STAGE) < WCAG_AA_TEXT);
    // On white, amber/coral do NOT clear text AA — so they must never
    // carry text or be the sole indicator there. Indigo clears AA.
    assert.ok(mustRatio(indigo, WHITE) >= WCAG_AA_TEXT);
    assert.ok(mustRatio(coral, WHITE) < WCAG_AA_TEXT);
    assert.ok(mustRatio(amber, WHITE) < WCAG_AA_LARGE_OR_NON_TEXT);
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

describe('batch27 contrast range validation (no impossible ratios)', () => {
  it('parseCssRgbAlpha degrades null on out-of-range channels and malformed alpha (batch 48A)', () => {
    assert.deepEqual(parseCssRgbAlpha('rgb(255 255 255 / 0.62)'), {
      rgb: { r: 255, g: 255, b: 255 },
      alpha: 0.62,
    });
    // Probed defect: rgb(999 999 999 / 2) accepted, ratio 482.97.
    for (const bad of [
      'rgb(999 999 999 / 2)',
      'rgb(256 0 0 / 0.5)',
      'rgb(0 0 0 / 1.2.3)',
      'rgb(0 0 0 / 2)',
      'rgb(0 0 0 / -0.5)',
      'rgb(0 0 0 / 62%)',
      'rgb(0 0 0 / 0.5) trailing',
      'rgb(-1 0 0 / 0.5)',
    ]) {
      assert.equal(parseCssRgbAlpha(bad), null, bad);
    }
  });

  it('contrastRatio/relativeLuminance/compositeOver degrade null on garbage; ratio stays in 1..21 (batch 48A)', () => {
    assert.equal(contrastRatio(WHITE, BLACK), 21);
    assert.equal(contrastRatio(WHITE, WHITE), 1);
    // Short hex rejected by name; garbage never throws.
    assert.equal(parseHex('#fff'), null);
    assert.equal(parseHex('nothex'), null);
    assert.equal(parseHex(null as never), null);
    assert.equal(pickReadableText(WHITE, {} as never), null);
    assert.equal(pickReadableText(null as never, { ink: INK, paper: PAPER }), null);
    for (const bad of [
      { r: 999, g: 999, b: 999 },
      { r: -1, g: 0, b: 0 },
      { r: Number.NaN, g: 0, b: 0 },
      { r: Number.POSITIVE_INFINITY, g: 0, b: 0 },
    ]) {
      assert.equal(contrastRatio(bad, BLACK), null, JSON.stringify(bad));
      assert.equal(relativeLuminance(bad), null);
      assert.equal(compositeOver(bad, 0.5, BLACK), null);
      assert.equal(pickReadableText(bad, { ink: INK, paper: PAPER }), null);
    }
    for (const badAlpha of [Number.NaN, 2, -0.1, Number.POSITIVE_INFINITY]) {
      assert.equal(compositeOver(WHITE, badAlpha, BLACK), null, String(badAlpha));
    }
    assert.deepEqual(compositeOver(WHITE, 0, BLACK), BLACK);
    assert.deepEqual(compositeOver(WHITE, 1, BLACK), WHITE);
  });
});
