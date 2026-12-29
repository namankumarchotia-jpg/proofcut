import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok((Array.isArray(v) && v.includes(e)) || (typeof v === 'string' && typeof e === 'string' && v.includes(e)), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  dayStampedTimelapseAudit, dormantRescueAudit, samplerFinaleAudit, surpriseInsideAudit,
  coverUpConstraintAudit, gatekeeperNegotiationAudit, micPassHesitationAudit,
  icebergRiverAudit, structureFirstVlogAudit, quotableMiningAudit, legalClipGateAudit,
  reviewVerdictLedgerAudit, clipSeedProvenanceAudit, publicPledgeAdviceAudit,
  secondMintAudit, unitySynchronyAudit, ethicalScarcityAudit, authorityFitAudit,
  manyOptionsOneDefaultAudit, saliencyOnsetAudit, curiosityWindowAudit,
  sweep20261227PromptBlock, SWEEP_20261227_ADVISORY,
} from './techniqueSweep20261227';
const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);
describe('sweep 20261227', () => {
  test('advisory only', () => {
    expect(SWEEP_20261227_ADVISORY.publishes).toBe(false);
    expect(SWEEP_20261227_ADVISORY.providerCalls).toBe(0);
  });
  test('timelapse stamps + rescue cliffhanger', () => {
    expect(codes(dayStampedTimelapseAudit({ lockedFrame: true }))).toContain('timelapse_stamps_invented');
    expect(dayStampedTimelapseAudit({ lockedFrame: true, stampsMonotonic: true, stampsFromMetadataOrUser: true, denseEarlySparseLate: true }).issues).toEqual([]);
    expect(codes(dormantRescueAudit({ endsBeforeCompletion: true }))).toContain('rescue_fake_cliffhanger');
  });
  test('sampler + surprise-inside + cover-up', () => {
    expect(codes(samplerFinaleAudit({ isSeriesFinale: true }))).toContain('sampler_not_near_complete');
    expect(codes(surpriseInsideAudit({ interiorInCover: true, stackedPayoffs: 2, reactionAudioKept: true }))).toContain('reveal_interior_spoiled');
    expect(codes(coverUpConstraintAudit({}))).toContain('coverup_constraint_hidden');
  });
  test('gatekeeper ethics + mic-pass', () => {
    expect(codes(gatekeeperNegotiationAudit({ disadvantageStaged: true }))).toContain('gatekeeper_staged_disadvantage');
    expect(codes(micPassHesitationAudit({}))).toContain('micpass_no_ability_question');
  });
  test('vlog iceberg + structure-first', () => {
    expect(codes(icebergRiverAudit({ explainsEverythingUpFront: true }))).toContain('vlog_front_loaded');
    expect(codes(structureFirstVlogAudit({ contextAddedBeforeStructure: true }))).toContain('vlog_context_before_structure');
  });
  test('quotable + legal gate + clip seeds', () => {
    expect(codes(quotableMiningAudit({ candidateCount: 40 }))).toContain('clip_too_many_candidates');
    expect(codes(legalClipGateAudit({ rightsStatus: 'unknown' }))).toContain('clip_rights_unknown');
    expect(legalClipGateAudit({ rightsStatus: 'licensed', sourceRecorded: true, scoreDecomposed: true }).issues).toEqual([]);
    expect(codes(clipSeedProvenanceAudit({}))).toContain('clip_markers_not_first');
  });
  test('review verdict ledger disclosure', () => {
    expect(codes(reviewVerdictLedgerAudit({}))).toContain('review_no_disclosure');
    expect(codes(reviewVerdictLedgerAudit({ disclosureShown: true, paidPriceShown: true }))).toContain('review_figures_invented');
  });
  test('pledge/advice + second mint + unity', () => {
    expect(codes(publicPledgeAdviceAudit({ promptType: 'pledge', hiddenEscalation: true }))).toContain('cta_covert_escalation');
    expect(codes(publicPledgeAdviceAudit({ promptType: 'opinion' }))).toContain('cta_opinion_distances');
    expect(codes(secondMintAudit({ extraIsWithheldCore: true }))).toContain('reciprocity_withheld_core');
    expect(codes(unitySynchronyAudit({ inventedTribalLabel: true }))).toContain('unity_invented_label');
  });
  test('scarcity + authority + choice default', () => {
    expect(codes(ethicalScarcityAudit({ scarcityClaimed: true, evergreenCountdown: true }))).toContain('scarcity_evergreen');
    expect(ethicalScarcityAudit({ scarcityClaimed: true, verifiableLimit: true, currentStateShown: true, reasonShown: true }).issues).toEqual([]);
    expect(codes(authorityFitAudit({ highRelevanceOrStakes: true, credentialShown: true, fieldFitsClaim: true }))).toContain('authority_no_evidence');
    expect(codes(manyOptionsOneDefaultAudit({ closingOptionCount: 6 }))).toContain('choice_no_default');
  });
  test('saliency + curiosity window', () => {
    expect(codes(saliencyOnsetAudit({ targetHighlight: 'colour-only' }))).toContain('saliency_colour_only');
    expect(codes(curiosityWindowAudit({ assetOnlyEndCard: true, incidentalItemCount: 3 }))).toContain('curiosity_window_overloaded');
  });
  test('prompt block routing + no invented figures', () => {
    const p = sweep20261227PromptBlock({ niche: 'gardening timelapse', goal: 'rescue reel' });
    expect(p).toContain('day stamps');
    expect(p).toContain('never invent');
    expect(p).toContain('nothing auto-publishes');
    expect(sweep20261227PromptBlock({ niche: 'podcast clip review' })).toContain('rights gate');
    expect(sweep20261227PromptBlock({ niche: 'street music' })).toContain('never staged disadvantage');
  });
});
