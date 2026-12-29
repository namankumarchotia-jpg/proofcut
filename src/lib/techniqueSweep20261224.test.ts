import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok((Array.isArray(v) && v.includes(e)) || (typeof v === 'string' && typeof e === 'string' && v.includes(e)), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  threeZonePageAudit, voxPopSamplerAudit, hiddenObjectRevealAudit,
  misconceptionControlAudit, additiveLayerHackAudit, brollMovementAudit,
  fontPersonalityAudit, hsvSaturationAudit, matchOnActionAudit,
  rampMotionBlurAudit, whipTransitionAudit, beatFitNestAudit,
  lexicalLoadAudit, conditionalRedundancyAudit, attentionalBlinkAudit,
  causalConsequenceAudit, sweep20261224PromptBlock, SWEEP_20261224_ADVISORY,
} from './techniqueSweep20261224';

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);

describe('sweep 20261224', () => {
  test('advisory only', () => {
    expect(SWEEP_20261224_ADVISORY.publishes).toBe(false);
    expect(SWEEP_20261224_ADVISORY.providerCalls).toBe(0);
  });
  test('three-zone + vox-pop licence', () => {
    expect(codes(threeZonePageAudit({ zones: ['a'], scenes: [{ conceptStated: true }] }))).toContain('concept_no_visual');
    expect(threeZonePageAudit({ zones: ['a', 'b', 'c'], scenes: [{ conceptStated: true, visualInFrame: true }], overlayUpdate: true }).issues).toEqual([]);
    expect(codes(voxPopSamplerAudit({ segments: [{ claims: 2, seconds: 3, keywordCaption: true }] }))).toContain('sampler_licence_unrecorded');
  });
  test('hidden-object order + misconception control', () => {
    expect(codes(hiddenObjectRevealAudit({ order: ['name-principle', 'visible'], footageLicenceRecorded: true }))).toContain('reveal_order_wrong');
    expect(codes(misconceptionControlAudit({ correctionClaim: true, beats: ['effect'] }))).toContain('correction_assertion_only');
  });
  test('additive layer + b-roll movement', () => {
    expect(codes(additiveLayerHackAudit({ addedLayers: 3 }))).toContain('hack_multi_layer');
    expect(codes(brollMovementAudit({ movements: ['push', 'push', 'push'] }))).toContain('broll_movement_repeat');
    expect(brollMovementAudit({ movements: ['push', 'pan', 'reveal'] }).issues).toEqual([]);
  });
  test('font router + hsv saturation', () => {
    expect(codes(fontPersonalityAudit({ niche: 'finance', fontPersonality: 'serif', families: 3, weightHierarchy: true, fontLicenceRecorded: true }))).toContain('font_too_many_families');
    expect(codes(hsvSaturationAudit({ colourSpace: 'rgb', clippedFractionBefore: 0.01, clippedFractionAfter: 0.1 }))).toContain('saturation_clipping');
  });
  test('match-on-action + ramp blur/whip/beat-fit', () => {
    expect(codes(matchOnActionAudit({ clips: [{}] }))).toContain('coverage_no_handles');
    expect(codes(rampMotionBlurAudit({ peakSpeed: 3, blurAtPeak: 0, directionAligned: true }))).toContain('ramp_no_blur');
    expect(codes(whipTransitionAudit({ rampOutPeak: 3, rampInPeak: 1, blurSpansSeam: true }))).toContain('whip_peak_mismatch');
    expect(codes(beatFitNestAudit({ endOffsetFrames: 5, uniformScale: 1.2 }))).toContain('beatfit_off_beat');
  });
  test('lexical load + redundancy keeps accessible track', () => {
    expect(codes(lexicalLoadAudit({ cues: [{ text: 'photosynthesis mitochondria 1847', dwellSec: 0.5 }] }))).toContain('caption_lexical_overload');
    expect(codes(conditionalRedundancyAudit({ scenes: [{ visualComplexity: 0.9, captionStyle: 'verbatim', accessibleTrackKept: false }], soundAssumedOn: true }))).toContain('accessible_track_removed');
  });
  test('attentional blink + causal consequence', () => {
    expect(codes(attentionalBlinkAudit({ mustNoticeMs: [1000, 1300] }))).toContain('attentional_blink_gap');
    expect(attentionalBlinkAudit({ mustNoticeMs: [1000, 1800] }).issues).toEqual([]);
    expect(codes(causalConsequenceAudit({ keyClaim: 'save first', consequenceBeats: 0 }))).toContain('claim_no_consequence');
  });
  test('prompt block niche routing + no invented figures', () => {
    const p = sweep20261224PromptBlock({ niche: 'education', goal: 'study notes' });
    expect(p).toContain('three-zone');
    expect(p).toContain('never invent');
    expect(p).toContain('nothing auto-publishes');
  });
});
