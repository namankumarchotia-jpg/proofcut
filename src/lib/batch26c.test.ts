import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { auditScriptGate, draftFromScenes } from './scriptAuditGate';

// Batch 26 piece C — scriptAuditGate defect #10 regressions.
// Dry fixtures only; no network/quota/publish.

const scene = (line: string, durationSec?: number) => ({
  voiceoverLine: line, onScreenCaption: line, visualDescription: line, durationSec,
});

describe('batch26 defect regressions (scriptAuditGate #10)', () => {
  it('1-scene script: only a hook beat, gate blocks on missing payoff', () => {
    const { draft } = draftFromScenes({ hook: 'Save 4000 rupees', scenes: [scene('Save 4000 rupees monthly')] });
    assert.deepEqual(draft.beats.map((b) => b.role), ['hook']);
    const r = auditScriptGate({
      hook: 'Save 4000 rupees', buyerDetail: '4000 rupees',
      scenes: [scene('Save 4000 rupees monthly')],
    });
    assert.equal(r.agencyPassed, false);
    assert.ok(r.blockedReasons.some((x) => /single-scene/.test(x)));
  });
  it('2-scene CTA last line is cta, not payoff, and gate blocks', () => {
    const scenes = [scene('Save 4000 rupees monthly'), scene('comment below and follow')];
    const { draft } = draftFromScenes({ hook: 'Save 4000 rupees', scenes });
    assert.deepEqual(draft.beats.map((b) => b.role), ['hook', 'cta']);
    const r = auditScriptGate({ hook: 'Save 4000 rupees', buyerDetail: '4000 rupees', scenes });
    assert.equal(r.agencyPassed, false);
    assert.ok(r.blockedReasons.some((x) => /no payoff beat distinct from the hook/.test(x)));
  });
  it('2-scene real payoff still passes the structural guard', () => {
    const scenes = [scene('Save 4000 rupees monthly'), scene('You keep 4000 rupees every month')];
    const { draft } = draftFromScenes({ hook: 'Save 4000 rupees', scenes });
    assert.deepEqual(draft.beats.map((b) => b.role), ['hook', 'payoff']);
    const r = auditScriptGate({ hook: 'Save 4000 rupees', buyerDetail: '4000 rupees', scenes });
    assert.ok(!r.blockedReasons.some((x) => /payoff beat/.test(x)));
  });
  it('Infinity/NaN durationSec never passes through', () => {
    const { draft } = draftFromScenes({
      hook: 'h',
      scenes: [scene('a', Infinity), scene('b', Number.NaN), scene('c', 3)],
    });
    assert.deepEqual(draft.beats.map((b) => b.durationSec), [undefined, undefined, 3]);
  });
});
