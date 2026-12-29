import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok((Array.isArray(v) && v.includes(e)) || (typeof v === 'string' && typeof e === 'string' && v.includes(e)), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  oneToolConstraintAudit, batchCountBoardAudit, quantifiedProofBookendsAudit,
  colourPourMoneyShotAudit, reverseTraceAudit, referenceRefusalAudit,
  abandonmentAnchorAudit, ownerHandoverAudit, villainHeroAudit,
  schemaVariationAudit, qualifyHookAudit, animateExplainRecordProveAudit,
  oneMomentDemoAudit, sensitiveBlurAudit, singleTestimonialAudit,
  descriptiveNormAudit, pricePresentationAudit, pickSavingHeadline,
  peerUgcPolishAudit, sweep20261226PromptBlock, SWEEP_20261226_ADVISORY,
} from './techniqueSweep20261226';

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);

describe('sweep 20261226', () => {
  test('advisory only', () => {
    expect(SWEEP_20261226_ADVISORY.publishes).toBe(false);
    expect(SWEEP_20261226_ADVISORY.providerCalls).toBe(0);
  });
  test('craft constraint + batch count invention gate', () => {
    expect(codes(oneToolConstraintAudit({ repeatedGesture: true, opensWithToolInventory: true }))).toContain('craft_constraint_not_hooked');
    expect(codes(batchCountBoardAudit({ identicalUnitCount: 200 }))).toContain('batch_count_invented');
    expect(batchCountBoardAudit({ identicalUnitCount: 200, countInHook: true, endsOnFullBatch: true, countFromFootageOrBuyer: true }).issues).toEqual([]);
  });
  test('proof bookends + colour pour + reverse trace', () => {
    expect(codes(quantifiedProofBookendsAudit({ proofOnlyInCaption: true }))).toContain('craft_proof_not_on_screen');
    expect(codes(colourPourMoneyShotAudit({ opensOnGreyWide: true, colourContrastShotExists: true, colourShotStartSec: 9 }))).toContain('factory_colour_shot_late');
    expect(codes(reverseTraceAudit({ opensOnFinished: true }))).toContain('factory_backward_unsignalled');
  });
  test('reference refusal + abandonment anchor + handover', () => {
    expect(codes(referenceRefusalAudit({ referenceLegibleSec: 0.3 }))).toContain('transform_reference_illegible');
    expect(codes(abandonmentAnchorAudit({ anchorInvented: true }))).toContain('restoration_anchor_invented');
    expect(codes(ownerHandoverAudit({ customerInFootage: true }))).toContain('service_no_recipient_reaction');
  });
  test('villain-hero + SCHEMA + qualify hook', () => {
    expect(codes(villainHeroAudit({ namedCompetitorWithoutEvidence: true }))).toContain('ad_competitor_villain');
    expect(codes(villainHeroAudit({ villainIsPainNotCompetitor: true, proofBeatPerClaim: true, hookCuriosityScore: 9, hookRelevanceScore: 2 }))).toContain('ad_clickbait_drift');
    expect(codes(schemaVariationAudit({ changedFields: ['angle', 'hook'] }))).toContain('ad_variant_angle_changed');
    expect(schemaVariationAudit({ changedFields: ['scene', 'evidence'] }).issues).toEqual([]);
    expect(codes(qualifyHookAudit({ scarcityClaimed: true }))).toContain('ad_scarcity_invented');
  });
  test('screen demo audits + blur gate', () => {
    expect(codes(animateExplainRecordProveAudit({ simultaneousEmphasisAnimations: 3, smallLabelSwapWithoutHighlight: true }))).toContain('demo_change_blindness');
    expect(codes(oneMomentDemoAudit({ zoomCount: 7 }))).toContain('demo_zoom_budget');
    expect(codes(sensitiveBlurAudit({ flaggedRegions: 2, unblurredRegions: 1 }))).toContain('screen_sensitive_unblurred');
    expect(sensitiveBlurAudit({ flaggedRegions: 2, unblurredRegions: 0 }).issues).toEqual([]);
  });
  test('testimonial + norm boomerang', () => {
    expect(codes(singleTestimonialAudit({ testimonialCountPerClaim: 4, starOverlayShown: true, verifiedReviewCount: 3 }))).toContain('proof_thin_review_count');
    expect(codes(descriptiveNormAudit({ crowdClaim: true, problemPrevalenceHook: true }))).toContain('norm_boomerang_hook');
  });
  test('price trio: rule of 100, ending router, partitioned total', () => {
    expect(pickSavingHeadline(50, 40)).toBe('percent');
    expect(pickSavingHeadline(1000, 800)).toBe('amount');
    expect(pickSavingHeadline(100, 100)).toBe(null);
    expect(codes(pricePresentationAudit({ goal: 'premium coaching', priceEnding: 'just-below', spokenCaptionCardMatch: true }))).toContain('price_ending_positioning');
    expect(codes(pricePresentationAudit({ spokenCaptionCardMatch: true, listPrice: 1000, salePrice: 800, headlineUnit: 'percent' }))).toContain('price_smaller_numeral_headline');
    expect(codes(pricePresentationAudit({ spokenCaptionCardMatch: true, itemised: true, totalOnSameCard: false }))).toContain('price_total_hidden');
  });
  test('peer UGC polish budget', () => {
    expect(codes(peerUgcPolishAudit({ format: 'peer ugc testimonial', adLookCues: 4, beautyGradeStack: true }))).toContain('ugc_overpolished');
    expect(peerUgcPolishAudit({ format: 'expertise tutorial', adLookCues: 5 }).issues).toEqual([]);
  });
  test('prompt block niche routing + no invented figures', () => {
    const p = sweep20261226PromptBlock({ niche: 'jewellery craft', goal: 'process reel' });
    expect(p).toContain('finished-hero first second');
    expect(p).toContain('never invent');
    expect(p).toContain('nothing auto-publishes');
    expect(sweep20261226PromptBlock({ niche: 'saas screen tutorial' })).toContain('sensitive-region scan');
    expect(sweep20261226PromptBlock({ niche: 'ugc ad product' })).toContain('exactly two SCHEMA fields');
  });
});
