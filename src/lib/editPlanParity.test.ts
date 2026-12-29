import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EFFECT_PRESETS, presetToRecipe } from '../components/EffectPresetPanel.tsx';
import { DEMO_SAMPLES, DEMO_STYLE_CARD } from '../components/DemoModePanel.tsx';
import { DEMO_SAMPLE_PACK, DEMO_STYLE_CARD_PACK } from '../data/demoSamples';
import { compileEditPlan, validateEditPlan, type EditPlan } from './editPlan';
import {
  presetStepToTechniqueNodes,
  techniqueNodesToPresetStep,
} from './editPlanPresetBridge';
import { leaveOneOutPacingEvaluation } from './editGrammarEvaluation';

function planWith(nodes: EditPlan['scenes'][number]['techniques']): EditPlan {
  return {
    version: 1,
    formatId: 'reels-shorts',
    title: 'parity',
    scenes: [{ id: 's1', startSec: 0, durationSec: 3, role: 'hook', techniques: nodes }],
    globalTechniques: [{ techniqueId: 'export-approval-gate', params: {} }],
  };
}

describe('W3 manual preset <-> edit-plan parity', () => {
  it('every EFFECT_PRESET round-trips manual -> recipe nodes -> manual', () => {
    for (const preset of EFFECT_PRESETS) {
      const step = presetToRecipe(preset, preset.step.params);
      assert.ok(step, preset.id);
      const nodes = presetStepToTechniqueNodes(step);
      const back = techniqueNodesToPresetStep(nodes);
      assert.ok(back, preset.id);
      assert.equal(back.techniqueId, step.techniqueId, preset.id);
      assert.deepEqual(back.params, step.params, preset.id);
    }
  });

  it('manual state compiles to real ffmpegFilters steps, same as code nodes', () => {
    for (const preset of EFFECT_PRESETS) {
      const nodes = presetStepToTechniqueNodes(presetToRecipe(preset, preset.step.params)!);
      const plan = planWith(nodes);
      const errors = validateEditPlan(plan).filter((i) => i.severity === 'error');
      assert.deepEqual(errors, [], preset.id);
      const { steps } = compileEditPlan(plan);
      const techniqueSteps = steps.filter((s) => s.sceneId === 's1');
      assert.equal(techniqueSteps.length, nodes.length, preset.id);
      for (const step of techniqueSteps) {
        assert.notEqual(step.kind, 'manual-review', `${preset.id}: ${step.techniqueId}`);
        assert.ok(step.instruction.length > 5, preset.id);
      }
    }
    const crossfade = compileEditPlan(
      planWith([{ techniqueId: 'crossfade', params: { durationSec: 0.25 } }])
    ).steps[0];
    assert.match(crossfade.instruction, /^xfade=transition=fade:duration=0\.250:offset=/);
    const ramp = compileEditPlan(
      planWith([{ techniqueId: 'speed-ramp', params: { speedFrom: 1.8, speedTo: 1, rampAt: 'start' } }])
    ).steps[0];
    assert.match(ramp.instruction, /setpts=\(PTS-STARTPTS\)\/1\.800/);
    assert.match(ramp.instruction, /atempo=/);
  });
});

describe('demo sample data pack', () => {
  it('matches W3 DemoModePanel copy exactly (no drift)', () => {
    assert.equal(DEMO_SAMPLE_PACK.length, DEMO_SAMPLES.length);
    for (const sample of DEMO_SAMPLE_PACK) {
      const ui = DEMO_SAMPLES.find((s) => s.id === sample.id);
      assert.ok(ui, sample.id);
      assert.equal(sample.label, ui.label);
      assert.equal(sample.title, ui.title);
      assert.equal(sample.hook, ui.hook);
      assert.deepEqual(sample.facts, ui.facts);
      assert.equal(sample.blockedReason, ui.blockedReason);
    }
    assert.equal(DEMO_STYLE_CARD_PACK.label, DEMO_STYLE_CARD.label);
    assert.equal(DEMO_STYLE_CARD_PACK.detail, DEMO_STYLE_CARD.detail);
  });

  it('blocked sample stays blocked; plans validate; labels everywhere', () => {
    const blocked = DEMO_SAMPLE_PACK.find((s) => s.id === 'blocked-index-funds');
    assert.equal(blocked?.approval, 'blocked');
    assert.match(blocked?.label ?? '', /Recorded sample — not generated live/);
    for (const sample of DEMO_SAMPLE_PACK) {
      assert.ok(sample.label.length > 10);
      const errors = validateEditPlan(sample.editPlan).filter((i) => i.severity === 'error');
      assert.deepEqual(errors, [], sample.id);
    }
    assert.equal(DEMO_STYLE_CARD_PACK.evidence.sampleSize, 1);
  });
});

describe('optimiser leave-one-out evaluation (62 measured profiles)', () => {
  it('reports honest pacing errors: niche median does not beat global', () => {
    const result = leaveOneOutPacingEvaluation();
    assert.equal(result.profiles, 62);
    assert.equal(result.nicheMedian.n, 51); // n=1 niches have no same-niche peers
    assert.equal(result.globalMedian.n, 62);
    // Exact measured values (9 Dec 2026, deterministic):
    assert.ok(Math.abs(result.nicheMedian.maeSec - 3.154) < 0.01);
    assert.ok(Math.abs(result.globalMedian.maeSec - 3.024) < 0.01);
    assert.ok(Math.abs(result.optimiserMean.maeSec - 3.197) < 0.01);
    assert.ok(result.nicheMedian.maeSec > result.globalMedian.maeSec);
    assert.equal(result.optimiserMean.hookSatisfied, 62);
  });
});
