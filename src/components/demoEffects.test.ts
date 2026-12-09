import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEMO_SAMPLES, DEMO_SAMPLE_LABEL, DEMO_STYLE_CARD } from './DemoModePanel.tsx';
import { EFFECT_PRESETS, presetToRecipe, recipeToPresetState } from './EffectPresetPanel.tsx';

const root = join(import.meta.dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

describe('honest demo mode (docs/DEMO_MODE_SPEC.md)', () => {
  const src = read('src/components/DemoModePanel.tsx');

  it('makes zero network/provider calls and writes nothing', () => {
    assert.doesNotMatch(src, /fetch\(|apiFetch|XMLHttpRequest|localStorage/);
  });

  it('includes a blocked recorded sample with its real numbers', () => {
    const blocked = DEMO_SAMPLES.find((s) => s.blockedReason);
    assert.ok(blocked);
    assert.match(blocked.label, /Recorded sample — not generated live/);
    assert.match(blocked.facts.join(' '), /17\.7 seconds/);
    assert.match(blocked.facts.join(' '), /5\.2\/10/);
    assert.match(blocked.blockedReason!, /Blocked from approval/);
  });

  it('blocked sample approval is disabled; ready sample is a labelled no-op rehearsal', () => {
    assert.match(src, /disabled[\s\S]{0,400}Approve \(blocked/);
    assert.match(src, /Rehearse approval \(does nothing — demo only\)/);
    assert.match(src, /nothing was approved, saved or posted/);
  });

  it('every sample surface carries its label; synthetic claims no metrics', () => {
    assert.ok((src.match(/sample\.label/g) ?? []).length >= 4);
    const synthetic = DEMO_SAMPLES.find((s) => !s.blockedReason)!;
    assert.match(synthetic.label, /Synthetic sample/);
    assert.match(synthetic.facts.join(' '), /No measured numbers/);
    assert.equal(DEMO_STYLE_CARD.label, DEMO_SAMPLE_LABEL);
    assert.match(DEMO_STYLE_CARD.detail, /n=1/);
  });

  it('demo is reachable from Home', () => {
    assert.match(read('src/components/OverviewView.tsx'), /<DemoModePanel \/>/);
  });
});

describe('manual effect presets mirror the declarative recipe', () => {
  it('covers zoom, captions, transition and speed ramp with plain labels', () => {
    const ids = new Set(EFFECT_PRESETS.map((p) => p.step.techniqueId));
    assert.deepEqual([...ids].sort(), ['caption_style', 'speed_ramp', 'transition', 'zoom_keyframes']);
    for (const p of EFFECT_PRESETS) assert.ok(p.label.length > 3 && p.detail.length > 10);
  });

  it('manual preset -> recipe -> manual state round-trips', () => {
    for (const preset of EFFECT_PRESETS) {
      const recipe = presetToRecipe(preset, preset.step.params);
      assert.equal(recipe.source, 'manual');
      const back = recipeToPresetState(recipe);
      assert.equal(back.presetId, preset.id);
      assert.deepEqual(back.params, preset.step.params);
    }
  });

  it('a code-method step with custom params still loads into the panel', () => {
    const back = recipeToPresetState({
      techniqueId: 'zoom_keyframes',
      params: { fromScale: 1.1, toScale: 1.4, easing: 'linear', anchor: 'centre' },
      source: 'code',
    });
    assert.equal(back.presetId, null);
    assert.deepEqual(back.params, { fromScale: 1.1, toScale: 1.4, easing: 'linear', anchor: 'centre' });
  });

  it('panel is honest that effects are not yet applied, approval unchanged', () => {
    const src = read('src/components/EffectPresetPanel.tsx');
    assert.match(src, /Not yet applied to generation/);
    assert.match(src, /nothing posts automatically/);
    assert.match(read('src/components/StudioView.tsx'), /<EffectPresetPanel \/>/);
  });
});

describe('round 2 shell fixes', () => {
  it('index.html is light with plain meta', () => {
    const html = read('index.html');
    assert.match(html, /<body class="bg-\[#F7F7F8\] text-\[#111827\]/);
    assert.doesNotMatch(html, /#0a0a0b|provenance tracking/);
    assert.match(html, /never posts without your approval/);
  });

  it('no SambaNova signup copy remains in studioUx', () => {
    assert.doesNotMatch(read('src/lib/studioUx.ts'), /sambanova/i);
  });

  it('Studio collapses secondary panels but summaries surface blockers', () => {
    const studio = read('src/components/StudioView.tsx');
    assert.ok((studio.match(/<CollapsiblePanel/g) ?? []).length >= 7);
    assert.match(studio, /FAILED — blocks approval/);
    assert.match(studio, /Your drafts \(\{workspace\.reelRuns\.length\}\)/);
    assert.doesNotMatch(studio, /aria-label="Select reel run"/);
  });
});
