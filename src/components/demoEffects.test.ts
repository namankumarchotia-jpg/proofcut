import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEMO_SAMPLES, DEMO_SAMPLE_LABEL, DEMO_STYLE_CARD } from './DemoModePanel.tsx';
import { techniqueSummary } from './EffectPresetPanel.tsx';
import { EDITING_TECHNIQUES } from '../data/editingTaxonomy.ts';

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

describe('manual technique panel renders the taxonomy (manual<->code parity)', () => {
  it('offers every taxonomy technique with evidence + execution status', () => {
    assert.equal(EDITING_TECHNIQUES.length, 44); // 41 in Round 2 + 3 evidence-clean additions in Round 3 (blur-fill-reframe, seamless-loop, audio-crossfade)
    const src = read('src/components/EffectPresetPanel.tsx');
    assert.match(src, /EDITING_TECHNIQUES\.map|domains\.map/);
    assert.match(src, /techniqueNodeToManualControls/);
    assert.match(src, /manualControlsToTechniqueNode/);
    assert.match(src, /Not yet executable/);
    assert.match(src, /no metric claimed/);
  });

  it('recipe summary shows technique + params in plain form', () => {
    assert.equal(
      techniqueSummary({ techniqueId: 'zoom-transition', params: { scaleTo: 1.4 } }),
      'Zoom cut / punch transition (scaleTo: 1.4)',
    );
    assert.match(techniqueSummary({ techniqueId: 'hard-cut', params: {} }), /default settings/);
  });

  it('Studio wires the panel: persisted choice, params in summary, honest status', () => {
    const studio = read('src/components/StudioView.tsx');
    assert.match(studio, /<EffectPresetPanel initialNode=\{manualTechnique\} onRecipeChange=\{handleManualTechnique\}/);
    assert.match(studio, /techniqueSummary\(manualTechnique\)/);
    assert.match(studio, /not yet applied to rendering/);
    assert.match(read('src/components/EffectPresetPanel.tsx'), /nothing posts automatically/);
  });
});

describe('round 2 shell fixes', () => {
  it('index.html is Proof Slate indigo paper with plain meta', () => {
    const html = read('index.html');
    assert.match(html, /<body class="bg-\[#E7EAF6\] text-\[#171A2E\]/);
    assert.doesNotMatch(html, /#0a0a0b|provenance tracking/);
    assert.match(html, /never posts without your approval/);
  });

  it('no SambaNova signup copy remains in studioUx', () => {
    assert.doesNotMatch(read('src/lib/studioUx.ts'), /sambanova/i);
  });

  it('Studio collapses secondary panels but summaries surface blockers', () => {
    const studio = read('src/components/StudioView.tsx');
    assert.ok((studio.match(/<CollapsiblePanel/g) ?? []).length >= 7);
    assert.match(studio, /plainCoherenceSummary\(selectedRun\.coherenceLint\)/);
    assert.match(studio, /Your drafts \(\{workspace\.reelRuns\.length\}\)/);
    assert.doesNotMatch(studio, /aria-label="Select reel run"/);
  });
});
