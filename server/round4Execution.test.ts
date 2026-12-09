import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { planEditPlanRenderExecution } from './serverRender';
import type { ReelRun } from '../src/types/studio';

describe('edit-plan render execution (Round 4)', () => {
  it('transition nodes drive scene transitions; unexecuted steps recorded honestly', () => {
    const run = { editPlan: { version: 1, formatId: 'reels-shorts', title: 't',
      scenes: [
        { id: 's1', startSec: 0, durationSec: 3, role: 'hook', techniques: [{ techniqueId: 'whip-pan', params: {} }] },
        { id: 's2', startSec: 3, durationSec: 3, role: 'body', techniques: [{ techniqueId: 'seamless-loop', params: {} }] },
      ],
      globalTechniques: [{ techniqueId: 'export-approval-gate', params: {} }] } } as unknown as ReelRun;
    const r = planEditPlanRenderExecution(run);
    assert.equal(r.transitionBySceneIndex[0], 'whip_pan');
    assert.ok(r.executedTechniqueIds.includes('whip-pan'));
    assert.ok(r.executedTechniqueIds.includes('seamless-loop'), 'loop blend renders in serverRender');
    assert.ok(r.loopBlendSec > 0);
  });
  it('no edit plan = empty report, no invented execution', () => {
    const r = planEditPlanRenderExecution({} as ReelRun);
    assert.deepEqual(r.executedTechniqueIds, []);
  });
});
describe('keyframed zoom execution (Round 6)', () => {
  it('keyframed-transform scale direction maps to ken burns preset', () => {
    const run = { editPlan: { version: 1, formatId: 'reels-shorts', title: 't',
      scenes: [{ id: 's1', startSec: 0, durationSec: 3, role: 'hook', techniques: [{ techniqueId: 'keyframed-transform', params: { scaleFrom: 1.2, scaleTo: 1 } }] }],
      globalTechniques: [] } } as unknown as ReelRun;
    assert.equal(planEditPlanRenderExecution(run).kenBurnsBySceneIndex[0], 'zoom_out_center');
  });
});
describe('caption style execution (Round 7)', () => {
  it('kinetic-captions style maps to caption animation', () => {
    const run = { editPlan: { version: 1, formatId: 'reels-shorts', title: 't',
      scenes: [{ id: 's1', startSec: 0, durationSec: 3, role: 'hook', techniques: [{ techniqueId: 'kinetic-captions', params: { style: 'typewriter' } }] }],
      globalTechniques: [] } } as unknown as ReelRun;
    assert.equal(planEditPlanRenderExecution(run).captionAnimation, 'typewriter');
  });
});
