import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

const read = (p: string) => readFileSync(p, 'utf8');

describe('v12 definitive design — Evidence Slate + glass/neon hint', () => {
  test('glass classes with solid + reduced-transparency fallbacks exist', () => {
    const css = read('src/index.css');
    for (const cls of ['.pc-glass', '.pc-glass-dark', '.pc-neon-line', '.pc-neon-indigo', '.pc-neon-coral', '.pc-neon-amber']) {
      assert.match(css, new RegExp(cls.replace('.', '\\.')));
    }
    assert.match(css, /backdrop-filter: blur\(var\(--glass-blur\)\)/);
    assert.match(css, /prefers-reduced-transparency: reduce/);
    assert.match(css, /prefers-reduced-motion: reduce/);
  });

  test('glass/neon applied only to process, decision, powerhouse surfaces', () => {
    assert.match(read('src/components/BehindTheScenesPanel.tsx'), /pc-glass pc-neon-process/);
    assert.match(read('src/components/FigmaUi.tsx'), /pc-glass pc-neon-decision/);
    assert.match(read('src/components/FullAutoPanel.tsx'), /pc-glass pc-neon-powerhouse/);
    assert.match(read('src/components/OverviewView.tsx'), /pc-glass pc-neon-decision/);
  });

  test('winner background remains Evidence Slate, not beige or dark takeover', () => {
    const css = read('src/index.css');
    assert.match(css, /--paper: #E7EAF6/);
    assert.doesNotMatch(css, /--paper: #FFF6E9/);
  });
});
