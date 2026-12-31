import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok((Array.isArray(v) && v.includes(e)) || (typeof v === 'string' && typeof e === 'string' && v.includes(e)), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  denialChainAudit, seriesPersonaAudit, brandedCoverRevealAudit, proofSplitAudit,
  metaGapHookAudit, stateNotSpaceAudit, plantFeetTourAudit, propertyVariantSetAudit,
  hookSpecificityAudit, clarityThenDelayAudit, hookVariantPackAudit, metricFixRoutingAudit,
  journeyFunnelAudit, shareModeAudit, relationshipPebbleAudit, coverCongruenceAudit,
  coverComplexityAudit, physicalMemoryRecapAudit, commentNormAudit,
  sweep20261230PromptBlock, SWEEP_20261230_ADVISORY,
} from './techniqueSweep20261230';
const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);
describe('sweep 20261230', () => {
  test('advisory only', () => {
    expect(SWEEP_20261230_ADVISORY.publishes).toBe(false);
    expect(SWEEP_20261230_ADVISORY.providerCalls).toBe(0);
  });
  test('denial chain + series persona', () => {
    expect(codes(denialChainAudit({ targetProduced: true }))).toContain('denial_chain_target_produced');
    expect(denialChainAudit({ denierCount: 3, deniersDifferOutfitRoomOnly: true, faceVoiceMatched: true, realisationFinalThird: true }).issues).toEqual([]);
    expect(codes(seriesPersonaAudit({}))).toContain('persona_unregistered');
  });
  test('branded cover reveal AI disclosure is fail not warn', () => {
    const r = brandedCoverRevealAudit({});
    expect(codes(r)).toContain('cover_reveal_no_ai_disclosure');
    expect(r.issues.find((i) => i.code === 'cover_reveal_no_ai_disclosure')?.severity).toBe('fail');
    expect(r.issues.find((i) => i.code === 'cover_reveal_final_frame_mismatch')?.severity).toBe('fail');
    expect(brandedCoverRevealAudit({ aiDisclosurePresent: true, finalFrameMatchesSuppliedPhoto: true, photoLicenceRecorded: true, logoLicenceRecorded: true }).issues).toEqual([]);
  });
  test('proof split + meta-gap', () => {
    expect(codes(proofSplitAudit({ syncOffsetFrames: 5 }))).toContain('proof_split_sync');
    expect(proofSplitAudit({ originalPanelLabelled: true, resultPanelLabelled: true, syncOffsetFrames: 0, labelsPersistProof: true, workflowAfterProof: true }).issues).toEqual([]);
    expect(codes(metaGapHookAudit({ featurePraiseOnly: true }))).toContain('meta_gap_feature_praise');
  });
  test('state not space + plant feet + property variants', () => {
    expect(codes(stateNotSpaceAudit({ narrationPresent: true }))).toContain('state_tour_leak');
    expect(codes(plantFeetTourAudit({ maxClipSeconds: 4, sameDirectionRun: 3 }))).toContain('plant_feet_direction_run');
    expect(codes(propertyVariantSetAudit({ sharedFirst3s: true }))).toContain('variant_shared_opening');
  });
  test('hook specificity + clarity delay + variant pack', () => {
    expect(codes(hookSpecificityAudit({ inventedCount: true }))).toContain('hook_expertise_unsourced');
    expect(codes(clarityThenDelayAudit({ delayedElementCount: 3 }))).toContain('clarity_delay_overload');
    expect(hookVariantPackAudit({ variantCount: 3, singleVariableEach: true, bodyIdentical: true }).issues).toEqual([]);
    expect(codes(hookVariantPackAudit({ nearIdentical: true }))).toContain('variant_pack_uncontrolled');
  });
  test('metric routing + journey funnel', () => {
    expect(codes(metricFixRoutingAudit({ judgedByViewsOnly: true }))).toContain('metric_views_only');
    expect(metricFixRoutingAudit({ metricsFromCaller: true, repairTargetSingle: true, nextGenInheritsConstraint: true }).issues).toEqual([]);
    expect(codes(journeyFunnelAudit({}))).toContain('journey_untagged');
  });
  test('share mode + pebble', () => {
    expect(codes(shareModeAudit({ shareMode: 'dm_send' }))).toContain('share_dm_status_only');
    expect(shareModeAudit({ shareMode: 'public_repost', senderImagePayoff: true, embarrassmentCheckPassed: true }).issues).toEqual([]);
    expect(codes(relationshipPebbleAudit({ genericShareCtaOnly: true }))).toContain('pebble_no_reaction_test');
  });
  test('cover congruence + complexity', () => {
    expect(codes(coverCongruenceAudit({ coverTextRepeatsTitle: true }))).toContain('cover_text_repeats_title');
    expect(codes(coverComplexityAudit({ elementCount: 1 }))).toContain('cover_too_empty');
    expect(codes(coverComplexityAudit({ elementCount: 9 }))).toContain('cover_overloaded');
    expect(coverComplexityAudit({ elementCount: 4, smallGridPreviewed: true }).issues).toEqual([]);
  });
  test('physical recap + comment norm', () => {
    expect(codes(physicalMemoryRecapAudit({ spokenRecapBeforeAnchor: true }))).toContain('recap_spoken_first');
    expect(codes(commentNormAudit({ pinOnlyQuestion: true }))).toContain('comment_norm_no_exemplar');
  });
  test('prompt block niche routing + figure honesty + override', () => {
    const p = sweep20261230PromptBlock({ niche: 'real estate', goal: 'hotel tour' });
    expect(p).toContain('AI-generated disclosure');
    expect(p).toContain('never invent');
    expect(p).toContain('Human approval gate unchanged');
    const c = sweep20261230PromptBlock({ niche: 'comedy', goal: 'skit', userOverrideMode: 'keep my ending' });
    expect(c).toContain('denial chain');
    expect(c).toContain('User override preserved');
  });
});
