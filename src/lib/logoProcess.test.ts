import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { artefactsReached, LOGO_ASSETS, LOGO_STAGE_VISUALS, logoVisualForStage } from './logoProcess';

describe('logo v8 process visual', () => {
  it('every stage has a visual, draft reassembles', () => {
    assert.equal(LOGO_STAGE_VISUALS.length, 8);
    assert.equal(logoVisualForStage('draft')?.splitPx, 0);
    assert.ok((logoVisualForStage('checks')?.splitPx ?? 0) > 0);
  });
  it('unknown stage is indeterminate, never faked', () => {
    assert.equal(logoVisualForStage(null), null);
    assert.deepEqual(artefactsReached(undefined), []);
  });
  it('artefacts only appear when reached', () => {
    assert.deepEqual(artefactsReached('hook'), ['Request in line', 'Hook card']);
    assert.ok(artefactsReached('draft').includes('9:16 draft'));
  });
  it('scissors travel down the zigzag then return', () => {
    const ys = LOGO_STAGE_VISUALS.slice(0, 7).map((v) => v.scissorsY);
    assert.deepEqual([...ys].sort((a, b) => a - b), ys);
  });
  it('brand assets listed', () => {
    assert.ok((LOGO_ASSETS as readonly string[]).includes('brand/favicon.svg'));
  });
});
