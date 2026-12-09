import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Source-level guards for the UI accessibility floor (9 Dec 2026, worker 3).
 * These pin regressions a mechanical recolour/copy pass already caused once:
 * dark text on the black video overlay, the indigo accent used as the error
 * colour, and gold-era naming surviving the light/indigo redesign.
 */
const root = join(import.meta.dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const componentFiles = readdirSync(join(root, 'src/components'))
  .filter((f) => f.endsWith('.tsx'))
  .map((f) => `src/components/${f}`);
const uiFiles = ['src/App.tsx', ...componentFiles];
const allUi = uiFiles.map(read).join('\n');

describe('accessibility floor in index.css', () => {
  const css = read('src/index.css');

  it('keeps a visible focus ring that utilities cannot remove', () => {
    // Unlayered :focus-visible (after the @layer base block) beats Tailwind's
    // utility layer, so focus:outline-none in components cannot kill it.
    const unlayered = css.slice(css.indexOf('Accessibility floor'));
    assert.match(unlayered, /:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent\)/);
  });

  it('gives buttons and fields a 44px minimum target', () => {
    assert.match(css, /button\s*\{[^}]*min-height:\s*2\.75rem/);
    assert.match(css, /button\s*\{[^}]*min-width:\s*2\.75rem/);
    assert.match(css, /select,\s*\ninput:not/);
  });

  it('honours prefers-reduced-motion and readable placeholders', () => {
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
    assert.match(css, /::placeholder\s*\{[^}]*color:\s*var\(--ink-muted\)/);
  });

  it('defines status colours separate from the accent', () => {
    assert.match(css, /--status-error:\s*#b91c1c/);
    assert.match(css, /--status-success:\s*#065f46/);
  });
});

describe('no dark-on-dark or accent-as-error regressions', () => {
  it('never puts dark or accent text on a black overlay', () => {
    assert.doesNotMatch(allUi, /text-\[#111827\][^"]*bg-black/);
    assert.doesNotMatch(allUi, /text-\[#4F46E5\][^"]*bg-black/);
  });

  it('errors say so in words and use the error colour, not [ERROR] in indigo', () => {
    assert.doesNotMatch(allUi, /\[ERROR\]/);
    assert.match(read('src/components/StudioView.tsx'), /border-\[#B91C1C\] bg-\[#FEF2F2\]/);
  });

  it('no gold-era naming or copy survives in the UI', () => {
    assert.doesNotMatch(allUi, /goldBtn|Proof Gold|\(GOLD\)/);
  });
});

describe('App shell', () => {
  const app = read('src/App.tsx');

  it('has a skip link to a focusable main landmark', () => {
    assert.match(app, /href="#main"/);
    assert.match(app, /<main id="main" tabIndex=\{-1\}/);
  });

  it('new-creator dialog is labelled, escapable, and its fields are labelled', () => {
    assert.match(app, /aria-labelledby="new-creator-title"/);
    assert.match(app, /e\.key === 'Escape'/);
    for (const id of ['new-creator-id', 'new-creator-handle', 'new-creator-followers', 'new-creator-name', 'new-creator-niche']) {
      assert.match(app, new RegExp(`htmlFor="${id}"`));
      assert.match(app, new RegExp(`id="${id}"`));
    }
  });
});

describe('plain copy on Voice / Brief / Results', () => {
  it('headings say what the section does, without internal section numbers', () => {
    assert.match(read('src/components/VoiceMaterialInboxView.tsx'), /Messages to check & safe reply drafts/);
    assert.match(read('src/components/VoiceMaterialInboxView.tsx'), /How you sound & topics to avoid/);
    assert.match(read('src/components/BriefMistakesView.tsx'), /Brief check: 10 checks/);
    assert.match(read('src/components/RunsResultsView.tsx'), /How your reels did/);
    assert.match(read('src/components/RunsResultsView.tsx'), /All reel attempts/);
  });

  it('results metric fields have real labels, not placeholder-only', () => {
    const results = read('src/components/RunsResultsView.tsx');
    for (const label of ['Views', 'Reach', 'Sends by DM', 'Average watch time in seconds', 'Date posted']) {
      assert.match(results, new RegExp(`aria-label="${label}"`));
    }
  });
});
