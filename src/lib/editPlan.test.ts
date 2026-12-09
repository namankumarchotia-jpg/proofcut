import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EDITING_FORMATS,
  EDITING_TECHNIQUES,
  FORMAT_BY_ID,
  taxonomyCoverage,
  techniquesForFormat,
} from '../data/editingTaxonomy';
import {
  compileEditPlan,
  editPlanFingerprint,
  validateEditPlan,
  type EditPlan,
} from './editPlan';
import {
  manualControlsToTechniqueNode,
  normalizeTechniqueNode,
  techniqueNodeToManualControls,
} from './editPlanConversion';
import {
  equalSplitBaseline,
  optimiseSceneDurations,
} from './editGrammarOptimiser';

const samplePlan: EditPlan = {
  version: 1,
  formatId: 'travel',
  title: 'Travel montage sample',
  scenes: [
    {
      id: 's1', startSec: 0, durationSec: 1.9, role: 'hook',
      techniques: [
        { techniqueId: 'hard-cut', params: {} },
        { techniqueId: 'kinetic-captions', params: { style: 'word_stagger' } },
      ],
    },
    {
      id: 's2', startSec: 1.9, durationSec: 2.8, role: 'payoff',
      techniques: [
        { techniqueId: 'ken-burns', params: { preset: 'zoom_in_center', scaleTo: 1.2 } },
        { techniqueId: 'match-cut', params: {} },
      ],
    },
  ],
  globalTechniques: [
    { techniqueId: 'loudness-normalise', params: { targetLufs: -14 } },
    { techniqueId: 'export-vertical-master', params: {} },
    { techniqueId: 'export-approval-gate', params: {} },
  ],
};

describe('editing taxonomy', () => {
  it('covers 8 long-form + 12 short-form formats and 41 techniques in 12 domains', () => {
    const cov = taxonomyCoverage();
    assert.equal(cov.formats, 20);
    assert.equal(cov.longForm, 8);
    assert.equal(cov.shortForm, 12);
    assert.equal(cov.techniques, 41);
    assert.equal(Object.keys(cov.byDomain).length, 12);
    assert.deepEqual(cov.byExecution, { implemented: 14, partial: 17, missing: 10 });
    assert.deepEqual(cov.byEvidence, { distilled47: 25, 'ave-shot': 1, general: 15 });
  });

  it('every technique cites evidence honestly and maps to real formats', () => {
    for (const t of EDITING_TECHNIQUES) {
      assert.ok(t.what.length > 10 && t.whenProsUseIt.length > 10, t.id);
      assert.ok(t.licence.length > 3, t.id);
      assert.ok(t.execution.via.length > 10, t.id);
      for (const f of t.formatIds) assert.ok(FORMAT_BY_ID.has(f), `${t.id} -> ${f}`);
      if (t.evidence.kind === 'general') {
        assert.equal(t.evidence.sampleSize, undefined, `${t.id} must not claim a sample size`);
      } else {
        assert.ok((t.evidence.sampleSize ?? 0) > 0, `${t.id} needs sample size`);
      }
    }
    for (const f of EDITING_FORMATS) {
      assert.ok(techniquesForFormat(f.id).length >= 5, f.id);
    }
  });
});

describe('edit-plan DSL', () => {
  it('validates the sample plan with only the match-cut not-executable warning', () => {
    const issues = validateEditPlan(samplePlan);
    assert.deepEqual(issues.filter((i) => i.severity === 'error'), []);
    assert.ok(issues.some((i) => i.code === 'not-executable' && i.techniqueId === 'match-cut'));
  });

  it('lint catches unknown technique, bad params, overlap, long hook', () => {
    const bad: EditPlan = {
      version: 1, formatId: 'reels-shorts', title: 'bad',
      scenes: [
        { id: 'a', startSec: 0, durationSec: 6, techniques: [{ techniqueId: 'nope', params: {} }] },
        { id: 'b', startSec: 5, durationSec: 2, techniques: [{ techniqueId: 'crossfade', params: { durationSec: 99, bogus: 1 } }] },
      ],
      globalTechniques: [],
    };
    const codes = validateEditPlan(bad).map((i) => i.code);
    for (const code of ['unknown-technique', 'timing-overlap', 'param-range', 'unknown-param', 'hook-long', 'no-approval-gate']) {
      assert.ok(codes.includes(code), code);
    }
  });

  it('compiles to ordered steps; missing techniques become manual-review, never dropped', () => {
    const { steps } = compileEditPlan(samplePlan);
    assert.equal(steps.length, 7);
    assert.ok(steps.every((s, i) => s.order === i + 1));
    const match = steps.find((s) => s.techniqueId === 'match-cut');
    assert.equal(match?.kind, 'manual-review');
    assert.match(steps.find((s) => s.techniqueId === 'loudness-normalise')?.instruction ?? '', /loudnorm=I=-14/);
    assert.equal(steps.find((s) => s.techniqueId === 'kinetic-captions')?.kind, 'graphics-op');
  });

  it('fingerprint is order-insensitive but param-sensitive (approval binding)', () => {
    const reordered: EditPlan = {
      ...samplePlan,
      scenes: [...samplePlan.scenes].reverse(),
      globalTechniques: [...samplePlan.globalTechniques].reverse(),
    };
    assert.equal(editPlanFingerprint(reordered), editPlanFingerprint(samplePlan));
    const edited: EditPlan = JSON.parse(JSON.stringify(samplePlan)) as EditPlan;
    edited.scenes[1].techniques[0].params.scaleTo = 1.3;
    assert.notEqual(editPlanFingerprint(edited), editPlanFingerprint(samplePlan));
  });
});

describe('manual <-> code conversion', () => {
  it('round-trips every technique with params, defaults omitted canonically', () => {
    for (const t of EDITING_TECHNIQUES) {
      const node = {
        techniqueId: t.id,
        params: Object.fromEntries(
          t.params.map((p) => [
            p.name,
            p.type === 'number'
              ? Math.min(p.max ?? 1, (p.default as number) + ((p.max ?? 1) - (p.min ?? 0)) / 10)
              : p.type === 'enum'
                ? (p.options ?? []).find((o) => o !== p.default) ?? p.default
                : !(p.default as boolean),
          ])
        ),
      };
      const controls = techniqueNodeToManualControls(node);
      assert.equal(controls.length, t.params.length, t.id);
      assert.deepEqual(manualControlsToTechniqueNode(t.id, controls), normalizeTechniqueNode(node), t.id);
      // Untouched controls (all defaults) produce an empty-param node.
      const untouched = techniqueNodeToManualControls({ techniqueId: t.id, params: {} });
      assert.deepEqual(manualControlsToTechniqueNode(t.id, untouched), { techniqueId: t.id, params: {} }, t.id);
    }
  });

  it('clamps out-of-range slider values like a real control', () => {
    const node = manualControlsToTechniqueNode('crossfade', [
      { techniqueId: 'crossfade', param: 'durationSec', widget: 'slider', value: 99, isDefault: false },
    ]);
    assert.equal(node.params.durationSec, 1.5);
  });
});

describe('edit-grammar optimiser prototype', () => {
  it('satisfies hook + beat constraints the equal-split baseline violates', () => {
    const req = {
      totalSec: 30, sceneCount: 10, targetShotSec: 3, hookMaxSec: 2,
      minSceneSec: 0.8, maxSceneSec: 10,
      beatTimesSec: Array.from({ length: 60 }, (_, i) => i * 0.5 + 0.25),
    };
    const baseline = equalSplitBaseline(req);
    const optimised = optimiseSceneDurations(req);
    assert.equal(baseline.hookSatisfied, false);
    assert.equal(optimised.feasible, true);
    assert.equal(optimised.hookSatisfied, true);
    assert.ok(Math.abs(optimised.durationsSec.reduce((a, b) => a + b, 0) - 30) < 1e-9);
    assert.ok((optimised.meanBeatDistanceSec ?? 1) < (baseline.meanBeatDistanceSec ?? 0));
    // Honest tradeoff: pacing deviation gets worse, not better.
    assert.ok(optimised.pacingMse > baseline.pacingMse);
  });

  it('reports infeasible instead of inventing an allocation', () => {
    const result = optimiseSceneDurations({
      totalSec: 5, sceneCount: 10, targetShotSec: 2, minSceneSec: 1, maxSceneSec: 3,
    });
    assert.equal(result.feasible, false);
    assert.deepEqual(result.durationsSec, []);
  });
});
