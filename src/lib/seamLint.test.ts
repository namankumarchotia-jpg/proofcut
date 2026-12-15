import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { auditSeams, seamPlan, type SeamScene } from './seamLint';

const head = (over: Partial<SeamScene> = {}): SeamScene => ({
  durationSec: 3,
  visualSourceType: 'talking_head',
  voiceoverLine: 'a spoken line',
  ...over,
});

describe('auditSeams', () => {
  test('flags hard cut between same-source talking heads with no cover/overlap', () => {
    const issues = auditSeams([head(), head(), head()]);
    assert.equal(issues.length, 2);
    assert.equal(issues[0].seamIndex, 1);
    assert.equal(issues[0].kind, 'uncovered_talking_head_jump');
  });

  test('B-roll on one side covers the seam', () => {
    const issues = auditSeams([
      head(),
      head({ visualSourceType: 'broll' }),
      head(),
    ]);
    assert.equal(issues.length, 0);
  });

  test('an audio-overlap cue smooths the seam', () => {
    const issues = auditSeams([head(), head({ soundCue: 'j-cut: voice continues over' })]);
    assert.equal(issues.length, 0);
  });

  test('source change (stock → talking head) is not a jump', () => {
    assert.equal(auditSeams([head({ visualSourceType: 'stock' }), head()]).length, 0);
  });
});

describe('seamPlan', () => {
  test('voiced talking-head jump → jl_overlap_broll with bounded overlap', () => {
    const [plan] = seamPlan([head(), head()]);
    assert.equal(plan.type, 'jl_overlap_broll');
    assert.ok(plan.audioOverlapSec >= 0.15 && plan.audioOverlapSec <= 0.45);
  });

  test('unvoiced talking-head jump → needs_cover, no fake overlap', () => {
    const [plan] = seamPlan([head({ voiceoverLine: '' }), head({ voiceoverLine: undefined })]);
    assert.equal(plan.type, 'needs_cover');
    assert.equal(plan.audioOverlapSec, 0);
  });

  test('covered / source-change seams are hard_cut_ok', () => {
    const plans = seamPlan([
      head(),
      head({ visualSourceType: 'broll' }),
      head({ soundCue: 'l-cut audio bridge' }),
    ]);
    assert.ok(plans.every((p) => p.type === 'hard_cut_ok'));
    assert.ok(plans[1].audioOverlapSec > 0, 'existing overlap cue keeps its overlap');
  });

  test('overlap never eats more than a quarter of a short scene', () => {
    const [plan] = seamPlan([head({ durationSec: 0.8 }), head({ durationSec: 4 })]);
    assert.ok(plan.audioOverlapSec <= 0.2 + 0.001, `overlap ${plan.audioOverlapSec}`);
  });
});

describe('batch32 seam fail-closed source fixes', () => {
  test('negated cues are no cover (both orders)', () => {
    const [a] = seamPlan([
      head({ soundCue: 'no b-roll cover, do not overlap audio' }),
      head(),
    ]);
    assert.equal(a.type, 'jl_overlap_broll');
    const [b] = seamPlan([head({ soundCue: 'b-roll: none' }), head()]);
    assert.equal(b.type, 'jl_overlap_broll');
    assert.equal(auditSeams([head({ soundCue: 'without cutaway' }), head()]).length, 1);
    // A real cue still covers.
    assert.equal(auditSeams([head({ soundCue: 'b-roll cover shot' }), head()]).length, 0);
  });

  test('unknown type needs review; corrupt duration unmeasured, no invented overlap', () => {
    const [unknown] = seamPlan([
      head({ visualSourceType: 'talking_head_closeup' }),
      head({ visualSourceType: 'talking_head_closeup' }),
    ]);
    assert.equal(unknown.type, 'needs_review');
    assert.equal(unknown.audioOverlapSec, 0);
    const [corrupt] = seamPlan([head({ durationSec: NaN }), head({ durationSec: 0.1 })]);
    assert.equal(corrupt.type, 'needs_review');
    assert.equal(corrupt.audioOverlapSec, 0);
    const issues = auditSeams([head({ visualSourceType: 'mystery' }), head()]);
    assert.equal(issues[0].kind, 'unknown_visual_type');
  });

  test('overlap capped at half the shorter scene; licensed label alone needs review (batch95)', () => {
    const [tiny] = seamPlan([head({ durationSec: 0.2 }), head({ durationSec: 2 })]);
    assert.ok(tiny.audioOverlapSec <= 0.1);
    // Batch 95 (batch94 hunt #1): licensed_stock label alone is
    // no licence evidence — needs_review, not hard_cut_ok.
    const [real] = seamPlan([
      head({ visualSourceType: 'creator_original' }),
      head({ visualSourceType: 'licensed_stock' }),
    ]);
    assert.equal(real.type, 'needs_review');
    const [known] = seamPlan([
      head({ visualSourceType: 'creator_original' }),
      head({ visualSourceType: 'stock' }),
    ]);
    assert.equal(known.type, 'hard_cut_ok');
  });
});

describe('batch45 seam source fixes (batch44 hunt item 7)', () => {
  test('Hindi/Hinglish negated cover is no cover; positive Hindi cue covers', () => {
    const [a] = seamPlan([
      head({ soundCue: 'b-roll nahi hai, overlap mat karo' }), head(),
    ]);
    assert.equal(a.type, 'jl_overlap_broll');
    const [b] = seamPlan([
      head({ soundCue: 'नहीं, बी-रोल मत लगाओ' }), head(),
    ]);
    assert.equal(b.type, 'jl_overlap_broll');
    assert.equal(auditSeams([head({ soundCue: 'बी-रोल लगाओ' }), head()]).length, 0);
  });
  test('empty/single/corrupt lists disclose unmeasured; non-string voice degrades', () => {
    assert.equal(auditSeams([])[0].kind, 'unmeasured_seam');
    assert.equal(auditSeams([head()])[0].kind, 'unmeasured_seam');
    assert.equal(seamPlan([])[0].type, 'needs_review');
    assert.equal(seamPlan(null as never)[0].type, 'needs_review');
    const [plan] = seamPlan([
      head({ voiceoverLine: 42 as never }), head(),
    ]);
    assert.equal(plan.type, 'needs_review');
    const issues = auditSeams([
      head(), head({ visualSourceType: 'banana\u202e9876543210' }),
    ]);
    assert.ok(!JSON.stringify(issues).includes('9876543210'));
  });
});
