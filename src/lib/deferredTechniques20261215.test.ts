import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFERRED_TECHNIQUES, aRollLockPlan, applicationContentPlan,
  caseByLengthAudit, colourVisionAudit, commentPersonaOpenAudit,
  deferredPromptBlock, depthTransitionPlan, diegeticWallTextPlan,
  edlBatchPlan, mangaPanelPlan, morphologicalBoxPlan,
  musicStopMuffledPlan, nineShotCoverageAudit, phoneCinematicPreset,
  pipZoomPhotoPlan, quoteSearchSourcingPlan, relightPassPlan,
  scaleLadderAudit, scamperVariantPlan, selectDeferredPromptRules,
  sortedBarRevealPlan, sunlightPreviewPlan, tellThenShowAudit,
  twinDivergenceAudit, type DefAdvisory,
} from './deferredTechniques20261215';
import { DEFERRED_KNOWLEDGE_BOOK_20261215 }
  from '../data/deferredKnowledgeBook20261215';

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);
const SCREENED = 'guaranteed returns, call 9876543210 now';
const assertWithheld = (v: unknown) => {
  const t = JSON.stringify(v);
  assert.ok(!t.includes('9876543210'));
  assert.ok(!/guaranteed returns/i.test(t));
};
const assertAdvisory = (r: DefAdvisory) => {
  assert.equal(r.advisoryOnly, true);
  assert.equal(r.approvalEffect, 'none');
  assert.equal(r.providerCalls, 0);
  assert.equal(r.publishes, false);
};
const getterBomb = (key: string) => {
  const o: Record<string, unknown> = {};
  Object.defineProperty(o, key, { enumerable: true, get() { throw new Error('boom'); } });
  return o;
};

describe('deferred cycle 3 registry + KB', () => {
  it('22 techniques, 22 KB entries, TRIBE excluded', () => {
    assert.equal(DEFERRED_TECHNIQUES.length, 22);
    assert.equal(DEFERRED_KNOWLEDGE_BOOK_20261215.length, 22);
    assert.ok(!JSON.stringify(DEFERRED_KNOWLEDGE_BOOK_20261215).includes('TRIBE'));
    for (const e of DEFERRED_KNOWLEDGE_BOOK_20261215) {
      assert.match(e.sourceLabel, /n=1/);
      assert.match(e.licence, /licence unknown/);
    }
  });
});

describe('hook/originality first', () => {
  it('comment persona: synthetic labelled passes, fake attribution blocks', () => {
    const ok = commentPersonaOpenAudit({ segment: 'late starters',
      commentText: 'I started too late, is it over?', syntheticLabelled: true,
      segmentWithinSec: 2, starterAction: 'Start with one small step',
      dataBeat: 'Most starters begin after thirty' });
    assertAdvisory(ok);
    assert.ok(!codes(ok).includes('persona_fabricated_attribution'));
    const bad = commentPersonaOpenAudit({ segment: 'late starters',
      commentText: 'real viewer said this', attributedToRealViewer: true });
    assert.ok(codes(bad).includes('persona_fabricated_attribution'));
    const screened = commentPersonaOpenAudit({ segment: SCREENED, commentText: SCREENED });
    assertWithheld(screened);
    assertWithheld(commentPersonaOpenAudit(getterBomb('segment')));
  });
  it('application content needs buyer case, figures guarded', () => {
    const ok = applicationContentPlan({ scenario: 'A shop owner with slow mornings',
      methodBeats: ['Map the morning rush', 'Apply the checklist live'],
      buyerDetail: 'shop owner, slow mornings' });
    assert.equal(ok.beats.length, 2);
    const bad = applicationContentPlan({ scenario: 'Client made 50000 rupees',
      methodBeats: ['Show it'], buyerDetail: 'a shop' });
    assert.ok(codes(bad).includes('deferred_invented_figure'));
    assert.ok(codes(applicationContentPlan({})).includes('application_no_scenario'));
  });
  it('scamper + morphological box', () => {
    const s = scamperVariantPlan({ seedLabel: 'winning list reel',
      variantsByLens: { substitute: ['swap narrator'], reverse: ['end first'] },
      shortlist: ['reverse'] });
    assert.equal(s.counts.substitute, 1);
    assert.ok(codes(s).includes('scamper_lens_empty'));
    const m = morphologicalBoxPlan({ dimensions: [
      { name: 'hook', values: ['desire', 'mistake'] },
      { name: 'proof', values: ['owned', 'borrowed'] },
      { name: 'payoff', values: ['save', 'share'] }],
      incompatiblePairs: ['desire+borrowed'], usedCells: ['desire|owned|save'] });
    assert.equal(m.totalCells, 8);
    assert.equal(m.usedCellCount, 1);
  });
});

describe('editing/sourcing plans', () => {
  it('edl batch bounded, per-reel approval', () => {
    const ok = edlBatchPlan({ reelCount: 10, exportFormats: ['xml', 'json'], reviewWall: true });
    assert.equal(ok.perReelApprovalRequired, true);
    assert.deepEqual(ok.exportFormats, ['xml', 'json']);
    assert.ok(codes(edlBatchPlan({ reelCount: 999 })).includes('edl_count_invalid'));
  });
  it('quote search: vision verify + agency block, licence unknown', () => {
    const ok = quoteSearchSourcingPlan({ scriptLine: 'the famous line', visionVerifyPlanned: true });
    assert.equal(ok.licenceUnknown, true);
    assert.equal(ok.licenceCleared, false);
    const bad = quoteSearchSourcingPlan({ scriptLine: 'x', agencyMode: true });
    assert.ok(codes(bad).includes('quote_agency_blocked'));
    assert.ok(codes(bad).includes('quote_no_vision_verify'));
  });
  it('tell-then-show, a-roll, nine-shot', () => {
    const t = tellThenShowAudit({ shots: [
      { connection: 'primary', claimAtSec: 1, proofAtSec: 2 },
      { connection: 'wallpaper' }, { connection: 'wallpaper' },
      { connection: 'wallpaper' }] });
    assert.ok(codes(t).includes('tell_show_wallpaper_over'));
    const a = aRollLockPlan({ voiceLockedFirst: true, clipIds: ['a', 'b', 'a'],
      actionBoundaryTrims: true });
    assert.equal(a.repeats, 1);
    assert.ok(codes(aRollLockPlan({})).includes('aroll_not_locked'));
    const n = nineShotCoverageAudit({ subjectSceneCount: 5,
      scales: ['wide', 'wide', 'wide'] });
    assert.ok(codes(n).includes('coverage_thin'));
    assert.ok(codes(n).includes('coverage_same_scale_run'));
  });
});

describe('data formats', () => {
  it('sorted bars need source, reveal ascending', () => {
    const ok = sortedBarRevealPlan({ rows: [
      { label: 'B', value: 20 }, { label: 'A', value: 5 }],
      benchmarkLabel: 'A', sourceLabel: 'buyer sheet', sourceDate: '2026-12-01' });
    assert.deepEqual(ok.revealOrder, ['A', 'B']);
    assert.ok(codes(sortedBarRevealPlan({ rows: [
      { label: 'A', value: 1 }, { label: 'B', value: 2 }] }))
      .includes('bars_no_source'));
  });
  it('twin divergence reconciles arithmetic', () => {
    const ok = twinDivergenceAudit({ inputA: 1000, inputB: 1000, periods: 12,
      ratePerPeriod: 0.01, endA: 1000, endB: 1127, interestMicroBeat: true });
    assert.equal(ok.reconciled, true);
    const bad = twinDivergenceAudit({ inputA: 1000, inputB: 2000, periods: 12,
      ratePerPeriod: 0.01, endA: 1000, endB: 99999 });
    assert.ok(codes(bad).includes('twin_input_mismatch'));
    assert.ok(codes(bad).includes('twin_arithmetic_unreconciled'));
  });
  it('scale ladder monotonic', () => {
    const ok = scaleLadderAudit({ passes: [
      { unit: 'metre', total: 10 }, { unit: 'decimetre', total: 14 },
      { unit: 'centimetre', total: 19 }] });
    assert.ok(!codes(ok).includes('ladder_not_monotonic'));
    const bad = scaleLadderAudit({ passes: [
      { unit: 'a', total: 10 }, { unit: 'b', total: 5 }, { unit: 'c', total: 9 }] });
    assert.ok(codes(bad).includes('ladder_not_monotonic'));
  });
});

describe('sound/typography/visual guards', () => {
  it('music stop rationed, muffle tagged', () => {
    assert.ok(codes(musicStopMuffledPlan({ musicStops: 3 }))
      .includes('music_stop_overuse'));
    const ok = musicStopMuffledPlan({ musicStops: 1, stopOnVerdictLine: true,
      muffledTransitions: ['flashback'] });
    assert.deepEqual(ok.muffled, ['flashback']);
  });
  it('case by length', () => {
    const r = caseByLengthAudit({ lines: [
      { text: 'THIS CAPTION LINE IS FAR TOO LONG', role: 'caption' },
      { text: 'SAVE THIS', role: 'label' },
      { text: 'Mixed case caption line here', role: 'caption' }] });
    assert.equal(r.flaggedLines, 1);
  });
  it('colour vision collapse + sunlight contrast', () => {
    const cv = colourVisionAudit({ pairs: [{ a: '#ff0000', b: '#00aa00' }] });
    assert.equal(cv.pairs.length, 1);
    assert.ok(codes(cv).includes('cvd_pair_collapses')
      || cv.pairs[0].collapses === false);
    const cvOk = colourVisionAudit({ pairs: [
      { a: '#ff0000', b: '#00aa00', nonColourDifferentiator: true }] });
    assert.ok(!codes(cvOk).includes('cvd_pair_collapses'));
    const sun = sunlightPreviewPlan({ textLuminance: 0.9, bgLuminance: 0.05 });
    assert.ok((sun.sunlightRatio ?? 99) < (sun.indoorRatio ?? 0));
  });
});

describe('visual format plans', () => {
  it('pip/wall/depth/manga/phone/relight', () => {
    assert.ok(codes(pipZoomPhotoPlan({ photoCount: 5 }))
      .includes('pip_not_buyer_owned'));
    const pip = pipZoomPhotoPlan({ photoCount: 5, photosBuyerOwned: true,
      flashSec: 0.4, sharpenOverlay: true });
    assertAdvisory(pip);
    assert.ok(codes(diegeticWallTextPlan({ titleText: 'Hello' }))
      .includes('wall_no_surface'));
    assert.ok(codes(depthTransitionPlan({ durationSec: 3, strength: 1 }))
      .includes('depth_duration'));
    assert.ok(codes(mangaPanelPlan({ panelCount: 6, agencyMode: true }))
      .includes('manga_agency_blocked'));
    const phone = phoneCinematicPreset({ fps: 24, shutterDenominator: 48,
      wbLocked: true, iso: 100 });
    assert.equal(phone.preset.shutter, '1/48');
    assert.ok(codes(relightPassPlan({ style: 'golden_hour', identityAlteration: true }))
      .includes('relight_identity'));
    assert.equal(relightPassPlan({ style: 'rembrandt', disclosed: true,
      comparePlainGrade: true }).style, 'rembrandt');
  });
  it('screened licence withheld, never cleared; getters fail closed', () => {
    const r = mangaPanelPlan({ panelCount: 4, artBuyerOwned: true,
      licenceNote: SCREENED });
    assertWithheld(r);
    assert.equal(r.licenceCleared, false);
    assertWithheld(edlBatchPlan(getterBomb('reelCount')));
    assertWithheld(sortedBarRevealPlan(getterBomb('rows')));
  });
});

describe('prompt selection', () => {
  it('auto picks hook-first + legibility guards; override preserved', () => {
    const sel = selectDeferredPromptRules({ niche: 'finance coach', goal: 'education' });
    assert.equal(sel.techniques[0], 'comment_persona_open');
    assert.ok(sel.techniques.includes('case_by_length'));
    assert.ok(sel.rules.join(' ').includes('figure-free'));
    const ov = selectDeferredPromptRules({
      userOverrideTechniques: ['manga_panel'], buyerDetail: 'own art' });
    assert.equal(ov.source, 'user_override');
    assert.deepEqual(ov.techniques, ['manga_panel']);
    assert.match(deferredPromptBlock({ niche: 'anime' }), /n=1/);
    assertWithheld(selectDeferredPromptRules({ niche: SCREENED, goal: SCREENED }));
  });
});
