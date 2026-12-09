import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Round 3 guards: labels, focus trap, canvas alternative, lazy views, demo nav. */
const root = join(import.meta.dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const files = [
  'src/App.tsx',
  ...readdirSync(join(root, 'src/components'))
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => `src/components/${f}`),
];

describe('every field has a programmatic label', () => {
  it('no input/select/textarea lacks aria-label, bound label, or wrapping label', () => {
    const offenders: string[] = [];
    for (const f of files) {
      const s = read(f);
      for (const m of s.matchAll(/<(input|select|textarea)\b/g)) {
        const window = s.slice(m.index, m.index + 600);
        const tagEnd = window.indexOf('/>') >= 0 && window.indexOf('/>') < window.indexOf('>\n')
          ? window.indexOf('/>')
          : window.indexOf('>\n');
        const tag = window.slice(0, tagEnd > 0 ? tagEnd : 600);
        if (/type="hidden"/.test(tag)) continue;
        if (/aria-label|aria-labelledby/.test(tag)) continue;
        const id = tag.match(/\bid="([^"]+)"/)?.[1];
        if (id && s.includes(`htmlFor="${id}"`)) continue;
        if (/\bid=\{/.test(tag)) continue; // dynamic id bound by caller label (EffectPresetPanel controls)
        const pre = s.slice(Math.max(0, m.index - 300), m.index);
        if (pre.includes('<label') && !pre.split('<label').pop()!.includes('</label>')) continue;
        offenders.push(`${f}:${s.slice(0, m.index).split('\n').length} <${m[1]}>`);
      }
    }
    assert.deepEqual(offenders, []);
  });
});

describe('modal focus trap + return', () => {
  const app = read('src/App.tsx');
  it('traps Tab, closes on Escape, returns focus to opener', () => {
    assert.match(app, /e\.key === 'Tab' && modalRef\.current/);
    assert.match(app, /e\.key === 'Escape'\) closeModal\(\)/);
    assert.match(app, /modalOpenerRef\.current\?\.focus\(\)/);
    assert.match(app, /modalOpenerRef\.current = e\.currentTarget/);
  });
});

describe('canvas text alternative', () => {
  const player = read('src/components/ReelCanvasPlayer.tsx');
  it('canvas is labelled, scene changes announced, transcript available', () => {
    assert.match(player, /role="img"[\s\S]{0,200}aria-label=\{`Reel preview:/);
    assert.match(player, /aria-live="polite"/);
    assert.match(player, /On-screen caption:[\s\S]{0,120}Voiceover:/);
    assert.match(player, /Read the scenes instead/);
  });
});

describe('navigation, headings, lazy views', () => {
  const app = read('src/App.tsx');
  it('demo is a sidebar navigation destination', () => {
    assert.match(app, /See the demo/);
    assert.match(app, /<DemoModePanel defaultOpen \/>/);
    assert.match(app, /aria-current=\{showDemo \? 'page' : undefined\}/);
  });
  it('heavy views are lazy-loaded behind Suspense; Home stays eager', () => {
    for (const v of ['StudioView', 'ProductionQueueView', 'VoiceMaterialInboxView', 'RunsResultsView', 'SetupHealthView', 'BriefMistakesView']) {
      assert.match(app, new RegExp(`const ${v} = lazy\\(`));
    }
    assert.match(app, /import \{ OverviewView \}/);
    assert.match(app, /<Suspense fallback=/);
  });
  it('Studio has a screen-level h2; run title is h3', () => {
    const studio = read('src/components/StudioView.tsx');
    assert.match(studio, /<h2 className="text-xl font-semibold text-\[#111827\]">Create from a topic<\/h2>/);
    assert.match(studio, /<h3 className="text-lg font-semibold text-\[#111827\]">\{selectedRun\.title\}<\/h3>/);
  });
});
