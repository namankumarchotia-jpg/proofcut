import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

describe('signature background v11 — Evidence Slate', () => {
  it('background system classes exist in CSS, pure gradients', () => {
    const css = read('src/index.css');
    for (const cls of ['.pc-bg', '.pc-sidebar-bg', '.pc-hero-bg', '.stamp-watermark', '.pc-stage-bg']) {
      assert.match(css, new RegExp(cls.replace('.', '\\.')));
    }
    assert.match(css, /Evidence Slate/);
    assert.match(css, /#E7EAF6|var\(--paper\)/);
    assert.doesNotMatch(css, /#fff6e9/i);
    assert.doesNotMatch(css.slice(css.indexOf('Slate Contact Sheet')), /url\(http/);
  });
  it('shell, sidebar and Home hero use the background system', () => {
    assert.match(read('src/App.tsx'), /pc-bg flex/);
    assert.match(read('src/App.tsx'), /pc-sidebar-bg/);
    assert.match(read('src/components/OverviewView.tsx'), /pc-hero-bg stamp-watermark/);
  });
  it('reduced-motion keeps background static', () => {
    assert.match(read('src/index.css'), /prefers-reduced-motion: reduce\) \{\s*\.pc-bg \{ background-attachment: scroll/);
  });
});
