import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok((Array.isArray(v) && v.includes(e)) || (typeof v === 'string' && typeof e === 'string' && v.includes(e)), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  objectPortalTransitionAudit, moodShiftBridgeAudit, threeBucketTeaserAudit,
  interiorsJourneyAudit, sfxPitchMatchAudit, preDropTensionAudit,
  targetedPodcastClipsAudit, segmentedGreenScreenAudit, bgmFamiliarityAudit,
  tempoDurationAudit, semanticSfxAudit, humourClaimAudit,
  hookConcretenessAudit, positiveGapPayoffAudit, sweep20261223PromptBlock,
  SWEEP_20261223_ADVISORY,
} from './techniqueSweep20261223';

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);

describe('sweep 20261223', () => {
  test('advisory only', () => {
    expect(SWEEP_20261223_ADVISORY.publishes).toBe(false);
    expect(SWEEP_20261223_ADVISORY.providerCalls).toBe(0);
  });
  test('portal licence + scale', () => {
    expect(codes(objectPortalTransitionAudit({}))).toContain('portal_licence_unrecorded');
    expect(objectPortalTransitionAudit({ preThrowSlowdown: true, blurOnThrowOnly: true, overlayScaleStart: 1, overlayScaleEnd: 2, maskBehindObject: true, overlayLicenceRecorded: true }).issues).toEqual([]);
  });
  test('mood shift bridge', () => {
    expect(codes(moodShiftBridgeAudit({ scenes: [{ energy: 0.9 }, { energy: 0.2 }] }))).toContain('mood_shift_no_bridge');
    expect(moodShiftBridgeAudit({ scenes: [{ energy: 0.9 }, { energy: 0.2, bridge: 'vows' }] }).issues).toEqual([]);
  });
  test('three buckets', () => {
    expect(codes(threeBucketTeaserAudit({ shots: [{ bucket: 'easy' }, { bucket: 'easy' }, { bucket: 'easy' }] }))).toContain('teaser_missing_establishing');
  });
  test('interiors journey', () => {
    expect(codes(interiorsJourneyAudit({ priceOverlaysDuringJourney: true }))).toContain('interiors_commerce_interrupt');
  });
  test('sfx pitch + pre-drop', () => {
    expect(codes(sfxPitchMatchAudit({ sfx: [{ semitoneShift: 5 }] }))).toContain('sfx_shift_too_large');
    expect(codes(preDropTensionAudit({ payoffBeats: [{ flatBgm: true }] }))).toContain('payoff_flat_bgm');
    expect(preDropTensionAudit({ payoffBeats: [{ flatBgm: true, preBeatMuteMs: 300 }] }).issues).toEqual([]);
  });
  test('podcast targeted', () => {
    const c = codes(targetedPodcastClipsAudit({ bulkMode: true, titles: ['x'.repeat(61)], loudnessLufs: -14 }));
    for (const x of ['podcast_bulk_no_override', 'podcast_title_too_long', 'podcast_loudness_off_target']) expect(c).toContain(x);
  });
  test('segmented green screen', () => {
    expect(codes(segmentedGreenScreenAudit({ segments: [{ swapMidSentence: true }] }))).toContain('greenscreen_swap_mid_sentence');
  });
  test('bgm familiarity + tempo', () => {
    expect(codes(bgmFamiliarityAudit({ denseNarration: true, familiarityScore: 0.1 }))).toContain('bgm_unknown_under_dense_narration');
    expect(codes(tempoDurationAudit({ bpm: 160, pleasantness: 0.2, durationSec: 60 }))).toContain('tempo_fast_unpleasant_long');
  });
  test('semantic sfx + humour', () => {
    expect(codes(semanticSfxAudit({ beats: [{ genericWhoosh: true, diegeticAvailable: true }] }))).toContain('sfx_generic_over_diegetic');
    expect(codes(humourClaimAudit({ jokes: [{ strength: 0.9, claimRelevance: 0.1, nearClaim: true }] }))).toContain('humour_strong_irrelevant_near_claim');
  });
  test('hook concreteness + positive gap', () => {
    expect(codes(hookConcretenessAudit({ concretenessScore: 0.05 }))).toContain('hook_pure_tease');
    expect(codes(hookConcretenessAudit({ concretenessScore: 0.95 }))).toContain('hook_full_summary');
    expect(hookConcretenessAudit({ concretenessScore: 0.5 }).issues).toEqual([]);
    const c = codes(positiveGapPayoffAudit({ curiosityLed: true, gapValence: 'negative' }));
    for (const x of ['gap_negative_only', 'payoff_equals_promise']) expect(c).toContain(x);
  });
  test('prompt block niche routing + approval', () => {
    const p = sweep20261223PromptBlock({ niche: 'wedding videography' });
    expect(p).toContain('establishing / emotional / easy');
    expect(p).toContain('Human approval gate unchanged');
    expect(sweep20261223PromptBlock({ niche: 'podcast clips' })).toContain('−23 LUFS');
  });
});
