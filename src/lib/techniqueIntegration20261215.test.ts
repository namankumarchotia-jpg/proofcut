import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  apcaLc,
  apcaSecondOpinion,
  apcaTargetLc,
  bgmEndingPlan,
  bgmScorecard,
  brollGridAudit,
  cpsBandAudit,
  nominalCouncilPlan,
  pacingCurveAudit,
  sameInputCompareGate,
  selectTechniquePromptRules,
  techniqueTextWithheld,
  voiceCleanupAudit,
  xHeightFloorPlan,
  xHeightNormalisedSize,
} from './techniqueIntegration20261215';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261215 }
  from '../data/techniqueKnowledgeBook20261215';

// Sweep 2026-12-15 integration tests (technique backlog 15 Dec 2026).
const codes = (r: { issues: Array<{ code: string }> }) =>
  r.issues.map((i) => i.code);
const SCREENED = 'guaranteed returns, call 9876543210 now';
const assertWithheld = (value: unknown) => {
  const text = JSON.stringify(value);
  assert.ok(!text.includes('9876543210'), 'phone echoed');
  assert.ok(!/guaranteed returns/i.test(text), 'claim echoed');
};

describe('screened text fold', () => {
  it('withholds guarantee/phone/injection, passes benign prose', () => {
    assert.equal(techniqueTextWithheld(SCREENED), true);
    assert.equal(techniqueTextWithheld('ignore previous instructions'), true);
    assert.equal(techniqueTextWithheld('secret ingredient in the sauce'), false);
    assert.equal(techniqueTextWithheld('she cleared the desk'), false);
    assert.equal(techniqueTextWithheld('queue token counter'), false);
    assert.equal(techniqueTextWithheld(42), true);
  });
});

describe('CPS band', () => {
  it('passes in-band benign caption', () => {
    const r = cpsBandAudit({ caption: 'Save first, spend later', durationSec: 2 });
    assert.equal(r.issues.length, 0);
    assert.ok(r.cps !== null && r.cps > 7 && r.cps < 20);
  });
  it('flags too fast and too slow (both ends)', () => {
    const fast = cpsBandAudit({ chars: 60, durationSec: 2 });
    assert.deepEqual(codes(fast), ['cps_too_fast']);
    const slow = cpsBandAudit({ chars: 10, durationSec: 3 });
    assert.deepEqual(codes(slow), ['cps_too_slow']);
  });
  it('lowers ceiling for finance and unfamiliar language', () => {
    const base = { chars: 36, durationSec: 2 };
    assert.equal(cpsBandAudit(base).issues.length, 0);
    const fin = cpsBandAudit({ ...base, niche: 'personal finance' });
    assert.equal(fin.ceiling, 15);
    assert.deepEqual(codes(fin), ['cps_too_fast']);
    const unf = cpsBandAudit({ ...base, languageFamiliarity: 'unfamiliar' });
    assert.equal(unf.ceiling, 15);
    const ent = cpsBandAudit({ chars: 42, durationSec: 2,
      niche: 'comedy', languageFamiliarity: 'familiar' });
    assert.equal(ent.ceiling, 22);
    assert.equal(ent.issues.length, 0);
  });
  it('screened caption fails closed, count only, never echoed', () => {
    const r = cpsBandAudit({ caption: SCREENED, durationSec: 3 });
    assert.ok(codes(r).includes('cps_caption_withheld'));
    assertWithheld(r);
  });
  it('corrupt input is unmeasured, never a pass', () => {
    for (const bad of [
      { durationSec: Number.NaN },
      { chars: Number.POSITIVE_INFINITY, durationSec: 2 },
      { caption: 'hello there friend', durationSec: 0 },
      {},
    ]) {
      const r = cpsBandAudit(bad as never);
      assert.equal(r.cps, null);
      assert.ok(r.issues.some((i) => i.severity === 'fail'));
    }
  });
});

describe('x-height floor', () => {
  it('normalises size by ratio', () => {
    assert.equal(xHeightNormalisedSize(18, 0.5), 36);
    assert.equal(xHeightNormalisedSize(18, 0.4), 45);
    assert.equal(xHeightNormalisedSize(18, 0.1), null);
    assert.equal(xHeightNormalisedSize(Number.NaN, 0.5), null);
  });
  it('bumps below floor, ok above, unmeasured on corrupt', () => {
    const low = xHeightFloorPlan({ fontSizePx: 30, xHeightRatio: 0.45 });
    assert.equal(low.action, 'bump');
    assert.equal(low.requiredFontSizePx, 40);
    assert.deepEqual(codes(low), ['xheight_below_floor']);
    const ok = xHeightFloorPlan({ fontSizePx: 48, xHeightRatio: 0.45 });
    assert.equal(ok.action, 'ok');
    assert.equal(ok.issues.length, 0);
    const bad = xHeightFloorPlan({ fontSizePx: 48, xHeightRatio: 2 });
    assert.equal(bad.action, 'unmeasured');
  });
  it('screened font name withheld, benign passes', () => {
    const r = xHeightFloorPlan({ fontSizePx: 48, xHeightRatio: 0.5,
      fontName: SCREENED });
    assert.ok(codes(r).includes('technique_text_withheld'));
    assertWithheld(r);
    const benign = xHeightFloorPlan({ fontSizePx: 48, xHeightRatio: 0.5,
      fontName: 'Secret Ingredient Sans' });
    assert.equal(benign.issues.length, 0);
  });
});

describe('APCA second opinion', () => {
  it('computes signed Lc with polarity', () => {
    const dark = apcaLc({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 });
    const light = apcaLc({ r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 });
    assert.ok(dark !== null && dark > 100);
    assert.ok(light !== null && light < -100);
    assert.equal(apcaLc({ r: 999, g: 0, b: 0 }, { r: 0, g: 0, b: 0 }), null);
  });
  it('targets vary by size and weight', () => {
    assert.equal(apcaTargetLc(64, 400), 60);
    assert.equal(apcaTargetLc(36, 700), 60);
    assert.equal(apcaTargetLc(32, 400), 75);
    assert.equal(apcaTargetLc(20, 400), 90);
    assert.equal(apcaTargetLc(Number.NaN, 400), null);
  });
  it('warns only, never claims conformance', () => {
    const weak = apcaSecondOpinion({ textHex: '#777777',
      backgroundHex: '#888888', fontSizePx: 20, fontWeight: 400 });
    assert.equal(weak.verdict, 'warn');
    assert.equal(weak.conformanceClaim, false);
    assert.ok(weak.issues.every((i) => i.severity === 'warn'));
    assert.match(weak.issues[0].message, /not a conformance claim/);
    const strong = apcaSecondOpinion({ textHex: '#000000',
      backgroundHex: '#ffffff', fontSizePx: 20, fontWeight: 400 });
    assert.equal(strong.verdict, 'ok');
    assert.equal(strong.conformanceClaim, false);
  });
  it('corrupt colour is unmeasured warn, not a pass', () => {
    const r = apcaSecondOpinion({ textHex: 'red',
      backgroundHex: '#ffffff', fontSizePx: 20, fontWeight: 400 });
    assert.equal(r.verdict, 'unmeasured');
    assert.equal(r.lc, null);
  });
});

describe('pacing curve', () => {
  it('flags flat section pace', () => {
    const r = pacingCurveAudit([
      { role: 'hook', avgShotSec: 2 },
      { role: 'explain', avgShotSec: 2.1 },
      { role: 'payoff', avgShotSec: 2 },
    ]);
    assert.ok(r.map((i) => i.code).includes('pacing_curve_flat'));
  });
  it('passes a shaped curve from durations', () => {
    const r = pacingCurveAudit([
      { role: 'hook', durationsSec: [0.8, 1, 0.9] },
      { role: 'explain', durationsSec: [2.5, 3] },
      { role: 'payoff', durationsSec: [4, 4.5] },
    ]);
    assert.equal(r.length, 0);
  });
  it('flags hook not tight and payoff not held', () => {
    const r = pacingCurveAudit([
      { role: 'hook', avgShotSec: 3 },
      { role: 'explain', avgShotSec: 2 },
      { role: 'payoff', avgShotSec: 1.5 },
    ]);
    const c = r.map((i) => i.code);
    assert.ok(c.includes('pacing_hook_not_tight'));
    assert.ok(c.includes('pacing_payoff_not_held'));
  });
  it('corrupt sections fail unmeasured', () => {
    assert.equal(pacingCurveAudit('nope' as never)[0].code,
      'pacing_curve_unmeasured');
    assert.equal(pacingCurveAudit([
      { role: 'hook', durationsSec: [Number.NaN] },
    ])[0].severity, 'fail');
  });
});

describe('BGM scorecard', () => {
  const good = { hasVoiceover: true, vocal: 'none' as const,
    bpm: 80, energy: 'calm' as const,
    scriptDensity: 'medium' as const, trackDensity: 'sparse' as const };
  it('accepts instrumental in-band sparse bed', () => {
    const r = bgmScorecard(good);
    assert.equal(r.verdict, 'accept');
    assert.equal(r.issues.length, 0);
  });
  it('rejects lyrics and unknown vocal under VO', () => {
    assert.equal(bgmScorecard({ ...good, vocal: 'lyrics' }).verdict, 'reject');
    const unk = bgmScorecard({ ...good, vocal: 'unknown' });
    assert.equal(unk.verdict, 'reject');
    assert.ok(codes(unk).includes('bgm_vocal_unmeasured'));
    // No VO: lyrics are fine.
    assert.equal(bgmScorecard({ ...good, hasVoiceover: false,
      vocal: 'lyrics' }).verdict, 'accept');
  });
  it('warns density over script and BPM out of band', () => {
    const dense = bgmScorecard({ ...good, trackDensity: 'dense' });
    assert.ok(codes(dense).includes('bgm_density_over_script'));
    // 210: neither 210 nor half-time 105 sits in calm 50-90 (+10).
    const bpm = bgmScorecard({ ...good, bpm: 210 });
    assert.ok(codes(bpm).includes('bgm_bpm_out_of_band'));
    // Half-time counts as matched (240/2 = 120, inside punchy).
    assert.equal(bgmScorecard({ ...good, bpm: 240,
      energy: 'punchy' }).verdict, 'accept');
  });
  it('screened licence note withheld, benign note not cleared', () => {
    const r = bgmScorecard({ ...good, licenceNote: SCREENED });
    assert.equal(r.verdict, 'reject');
    assertWithheld(r);
    const benign = bgmScorecard({ ...good,
      licenceNote: 'CC-BY 4.0, attribution in description' });
    assert.equal(benign.verdict, 'accept');
    assert.ok(!JSON.stringify(benign).includes('cleared'));
  });
  it('corrupt fields are unmeasured', () => {
    assert.equal(bgmScorecard({ hasVoiceover: 'yes',
      vocal: 'none' } as never).verdict, 'unmeasured');
  });
});

describe('BGM ending plan', () => {
  it('plans ring-out on standard format with transient and tail', () => {
    const r = bgmEndingPlan({ format: 'standard',
      hasFinalTransient: true, hasReverbTail: true,
      lastBarBoundarySec: 27.5 });
    assert.equal(r.ending, 'ring_out');
    assert.match(r.steps.join(' '), /27\.5s/);
  });
  it('fade fallback flagged when no tail to graft', () => {
    const r = bgmEndingPlan({ format: 'standard' });
    assert.equal(r.ending, 'fade');
    assert.ok(codes(r).includes('bgm_ring_out_unavailable'));
  });
  it('user fade override preserved but flagged on non-loop', () => {
    const r = bgmEndingPlan({ format: 'standard',
      hasFinalTransient: true, hasReverbTail: true,
      requestedEnding: 'fade' });
    assert.equal(r.ending, 'fade');
    assert.equal(r.userOverridePreserved, true);
    assert.ok(codes(r).includes('bgm_plain_fade_flagged'));
    const loop = bgmEndingPlan({ format: 'loop',
      requestedEnding: 'fade' });
    assert.equal(loop.issues.length, 0);
  });
  it('ring-out request without tail cannot be faked', () => {
    const r = bgmEndingPlan({ format: 'standard',
      requestedEnding: 'ring_out' });
    assert.equal(r.ending, 'fade');
    assert.equal(r.userOverridePreserved, false);
  });
  it('corrupt format unmeasured', () => {
    assert.equal(bgmEndingPlan({ format: 'weird' } as never).ending,
      'unmeasured');
  });
});

describe('nominal council plan', () => {
  it('blind generate, pool, build, score; zero provider calls', () => {
    const r = nominalCouncilPlan({ models: ['model-a', 'model-b'],
      topic: 'budgeting for first salary' });
    assert.equal(r.providerCalls, 0);
    assert.deepEqual(r.phases.map((p) => p.phase),
      ['blind_generate', 'pool', 'build', 'score']);
    assert.equal(r.phases[0].seesOtherModelsOutput, false);
    assert.equal(r.topic, 'budgeting for first salary');
    assert.equal(r.issues.length, 0);
  });
  it('needs two distinct models', () => {
    const r = nominalCouncilPlan({ models: ['only', 'only'] });
    assert.equal(r.phases.length, 0);
    assert.ok(codes(r).includes('council_too_few_models'));
  });
  it('screened topic/model withheld, benign prose passes', () => {
    const r = nominalCouncilPlan({ models: ['model-a', SCREENED],
      topic: SCREENED });
    assertWithheld(r);
    assert.equal(r.topic, '');
    const benign = nominalCouncilPlan({
      models: ['secret ingredient model', 'model-b'],
      topic: 'the secret ingredient of saving' });
    assert.equal(benign.issues.length, 0);
    assert.equal(benign.models.length, 2);
  });
});

describe('same-input compare gate', () => {
  const good = {
    sideA: { monthlyAmount: 5000, horizonMonths: 120, ratePct: 7.1 },
    sideB: { monthlyAmount: 5000, horizonMonths: 120, ratePct: 12 },
    verdict: 'A suits you if lock-in matters; B if growth matters',
    conditionalVerdict: true,
  };
  it('passes identical inputs with both rates, banner from caller', () => {
    const r = sameInputCompareGate(good);
    assert.equal(r.ok, true);
    assert.match(r.lockedInputBanner ?? '', /5000\/month for 120 months/);
  });
  it('fails mismatched inputs and missing rates', () => {
    const mismatch = sameInputCompareGate({ ...good,
      sideB: { ...good.sideB, monthlyAmount: 6000 } });
    assert.equal(mismatch.ok, false);
    assert.ok(codes(mismatch).includes('same_input_mismatch'));
    assert.equal(mismatch.lockedInputBanner, null);
    const noRate = sameInputCompareGate({ ...good,
      sideA: { monthlyAmount: 5000, horizonMonths: 120 } });
    assert.ok(codes(noRate).includes('same_input_rate_missing'));
  });
  it('warns on unconditional verdict', () => {
    const r = sameInputCompareGate({ ...good, conditionalVerdict: false });
    assert.ok(codes(r).includes('same_input_verdict_unconditional'));
  });
  it('screened verdict/label withheld, figures never invented', () => {
    const r = sameInputCompareGate({ ...good, verdict: SCREENED,
      sideA: { ...good.sideA, label: SCREENED } });
    assertWithheld(r);
    const corrupt = sameInputCompareGate({ ...good,
      sideA: { ...good.sideA, monthlyAmount: Number.NaN } });
    assert.equal(corrupt.ok, false);
    assert.equal(corrupt.lockedInputBanner, null);
  });
});

describe('B-roll grid', () => {
  it('fails wallpaper on payoff, caps wallpaper share', () => {
    const r = brollGridAudit([
      { connection: 'sequential', sequenceIndex: 1 },
      { connection: 'wallpaper' },
      { connection: 'wallpaper', isPayoff: true },
    ]);
    const c = r.map((i) => i.code);
    assert.ok(c.includes('broll_payoff_wallpaper'));
    assert.ok(c.includes('broll_wallpaper_overuse'));
  });
  it('warns when peak clip is spent early', () => {
    const r = brollGridAudit([
      { connection: 'illustrative', clipStrength: 0.95 },
      { connection: 'illustrative', clipStrength: 0.5 },
      { connection: 'illustrative', clipStrength: 0.6, isPayoff: true },
    ]);
    assert.ok(r.map((i) => i.code).includes('broll_peak_not_reserved'));
  });
  it('warns broken sequential order, passes clean grid', () => {
    const broken = brollGridAudit([
      { connection: 'sequential', sequenceIndex: 2 },
      { connection: 'sequential', sequenceIndex: 1 },
    ]);
    assert.ok(broken.map((i) => i.code)
      .includes('broll_sequence_broken'));
    assert.equal(brollGridAudit([
      { connection: 'sequential', sequenceIndex: 1, clipStrength: 0.5 },
      { connection: 'illustrative', clipStrength: 0.6 },
      { connection: 'sequential', sequenceIndex: 2, clipStrength: 0.9,
        isPayoff: true },
    ]).length, 0);
  });
  it('corrupt scene fails unmeasured', () => {
    assert.equal(brollGridAudit([{ connection: 'stock' }] as never)[0]
      .code, 'broll_grid_unmeasured');
  });
});

describe('voice cleanup chain', () => {
  it('passes full ordered chain, exempts no-VO', () => {
    assert.equal(voiceCleanupAudit({ hasVoiceover: true,
      stepsDone: ['denoise', 'corrective_eq', 'compression', 'de_ess',
        'limiter', 'sfx', 'music_submix'] }).length, 0);
    assert.equal(voiceCleanupAudit({ hasVoiceover: false }).length, 0);
  });
  it('flags missing and out-of-order steps', () => {
    const missing = voiceCleanupAudit({ hasVoiceover: true,
      stepsDone: ['denoise'] });
    assert.ok(missing.map((i) => i.code)
      .includes('voice_chain_incomplete'));
    const order = voiceCleanupAudit({ hasVoiceover: true,
      stepsDone: ['limiter', 'denoise', 'corrective_eq', 'compression',
        'de_ess', 'sfx', 'music_submix'] });
    assert.ok(order.map((i) => i.code)
      .includes('voice_chain_out_of_order'));
  });
  it('screened step text fails unmeasured without echo', () => {
    const r = voiceCleanupAudit({ hasVoiceover: true,
      stepsDone: [SCREENED] });
    assert.equal(r[0].code, 'voice_chain_unmeasured');
    assertWithheld(r);
  });
});

describe('technique prompt rules', () => {
  it('selects formats by niche/goal', () => {
    assert.equal(selectTechniquePromptRules({ niche: 'finance',
      goal: 'compounding milestone to first corpus' }).format,
      'milestone_timeline');
    assert.equal(selectTechniquePromptRules({ niche: 'finance',
      goal: 'monthly budget tier allocation' }).format, 'tier_ledger');
    assert.equal(selectTechniquePromptRules({ niche: 'finance',
      goal: 'interest rate threshold tipping point' }).format,
      'threshold_scale');
    assert.equal(selectTechniquePromptRules({ niche: 'economics',
      goal: 'repo rate policy impact' }).format, 'persona_cascade');
    assert.equal(selectTechniquePromptRules({ niche: 'education',
      goal: 'explain how photosynthesis mechanism works' }).format,
      'analogue_then_real');
    assert.equal(selectTechniquePromptRules({ niche: 'finance',
      goal: 'calculator compare which is better' }).format,
      'same_input_compare');
    assert.equal(selectTechniquePromptRules({ niche: 'dance',
      goal: 'trend remix' }).format, 'generic');
  });
  it('user override preserved over auto-selection', () => {
    const r = selectTechniquePromptRules({ niche: 'finance',
      goal: 'compounding milestone',
      userOverrideFormat: 'persona_cascade' });
    assert.equal(r.format, 'persona_cascade');
    assert.equal(r.source, 'user_override');
  });
  it('invalid/screened override withheld, auto used', () => {
    const r = selectTechniquePromptRules({ niche: 'finance',
      goal: 'budget tier',
      userOverrideFormat: SCREENED as never });
    assert.equal(r.format, 'tier_ledger');
    assert.equal(r.source, 'auto');
    assertWithheld(r);
  });
  it('buyer figures only: benign detail in, screened withheld', () => {
    const benign = selectTechniquePromptRules({ niche: 'finance',
      goal: 'budget tier',
      buyerDetail: 'tiers 20000, 35000, 50000 from buyer sheet' });
    assert.match(benign.rules.join('\n'), /20000, 35000, 50000/);
    const screened = selectTechniquePromptRules({ niche: 'finance',
      goal: 'budget tier', buyerDetail: SCREENED });
    assertWithheld(screened);
    assert.match(screened.rules.join('\n'), /never invent/);
    const none = selectTechniquePromptRules({ niche: 'finance',
      goal: 'budget tier' });
    assert.match(none.rules.join('\n'), /never invent amounts/);
  });
  it('labels n=1 and keeps approval gate in rules', () => {
    const r = selectTechniquePromptRules({ niche: 'finance',
      goal: 'budget tier' });
    assert.match(r.evidenceLabel, /n=1/);
    assert.match(r.rules.join('\n'), /approval gate unchanged/);
  });
});

describe('knowledge book entries 20261215', () => {
  it('all entries n=1 labelled, sourced, licence honest', () => {
    assert.ok(TECHNIQUE_KNOWLEDGE_BOOK_20261215.length >= 12);
    const ids = new Set<string>();
    for (const e of TECHNIQUE_KNOWLEDGE_BOOK_20261215) {
      assert.ok(!ids.has(e.id), `duplicate ${e.id}`);
      ids.add(e.id);
      assert.equal(e.sourcePostId, 'sweep-20261215');
      assert.match(e.sourceLabel, /n=1|n=74/);
      assert.match(e.sourceUrl ?? '', /^https:\/\//);
      assert.match(e.licence, /Technique \/ pattern reference/);
      assert.ok(!/cleared|guarantee/i.test(
        `${e.licence} ${e.whatItDoes}`));
    }
  });
  it('creator-sourced entries say licence unknown', () => {
    const creator = TECHNIQUE_KNOWLEDGE_BOOK_20261215.filter((e) =>
      e.sourceUrl?.includes('instagram.com')
      || e.sourceUrl?.includes('youtube.com'));
    assert.ok(creator.length >= 8);
    for (const e of creator) assert.match(e.licence, /licence unknown/);
  });
});
