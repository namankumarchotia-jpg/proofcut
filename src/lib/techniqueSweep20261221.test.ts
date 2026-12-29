import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok(Array.isArray(v) && v.includes(e), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  audioDemoChapterAudit, bgmIntentRouterAudit, bgmMoodCongruenceAudit,
  claimProofWindowAudit, eliminationListAudit, frequencyBandSfxAudit,
  gossipRelayAnalogyAudit, incentiveNamedCtaAudit, interruptRotationAudit,
  knowabilityHookAudit, peakPauseCouplingAudit, priceAnchorLimitationAudit,
  progressiveTableAudit, sfxAbSandwichAudit, sfxTimelineBreakdownAudit,
  sweep20261221PromptBlock, taxonomyMontageAudit,
} from './techniqueSweep20261221';

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);

describe('sweep 20261221', () => {
  test('sfx timeline breakdown', () => {
    expect(codes(sfxTimelineBreakdownAudit({ scenes: [{ durationSec: 4, soundLayers: [] }] })))
      .toContain('sfx_scene_no_sound_layer');
    expect(sfxTimelineBreakdownAudit({
      scenes: [{ durationSec: 4, soundLayers: ['ambience', 'hit'] }], trackStripRendered: true,
    }).issues).toEqual([]);
  });
  test('incentive-named CTA', () => {
    expect(codes(incentiveNamedCtaAudit({ goal: 'leads', ctaText: 'comment below' })))
      .toContain('cta_incentive_not_named');
    expect(incentiveNamedCtaAudit({
      goal: 'leads', keyword: 'TEMPLATES', namedAsset: '3 hook templates PDF',
      commentReplyText: 'Sent!', dmText: 'Here is the PDF',
    }).issues).toEqual([]);
    expect(incentiveNamedCtaAudit({ goal: 'entertainment', ctaText: 'tag a friend' }).issues).toEqual([]);
  });
  test('bgm intent router', () => {
    expect(codes(bgmIntentRouterAudit({ intent: 'story', durationSec: 30, instrumentation: 'fast phonk beat' })))
      .toContain('bgm_intent_instrumentation_mismatch');
    expect(bgmIntentRouterAudit({ intent: 'story', durationSec: 30, instrumentation: 'slow piano' }).issues).toEqual([]);
    expect(codes(bgmIntentRouterAudit({ intent: 'text-card', durationSec: 6, instrumentation: 'sparse ambient' })))
      .toContain('bgm_short_reel_sparse_track');
  });
  test('gossip relay', () => {
    expect(codes(gossipRelayAnalogyAudit({ incident: 'quit job', characters: ['mother'] })))
      .toContain('gossip_characters_low');
    expect(gossipRelayAnalogyAudit({
      incident: 'quit job', characters: ['mother', 'father'],
      analogies: ['bus seat', 'auto rickshaw'], verdictLine: 'HR will call back',
      audienceQuestion: 'How would your HR handle it?',
    }).issues).toEqual([]);
  });
  test('sfx ab sandwich', () => {
    expect(codes(sfxAbSandwichAudit({ rawClipIds: ['a', 'b'], afterClipIds: ['b', 'a'] })))
      .toContain('sfx_ab_shots_mismatch');
    expect(sfxAbSandwichAudit({
      rawClipIds: ['a', 'b'], afterClipIds: ['a', 'b'], timelineInsert: true, rawLabelled: true,
    }).issues).toEqual([]);
  });
  test('audio demo chapters', () => {
    expect(codes(audioDemoChapterAudit({ chapters: [{ name: 'riser', demoHeard: false }] })))
      .toContain('audio_chapter_described_not_heard');
    expect(audioDemoChapterAudit({
      chapters: [{ name: 'riser', demoHeard: true, cutOnTransient: true }],
    }).issues).toEqual([]);
  });
  test('taxonomy montage', () => {
    expect(codes(taxonomyMontageAudit({ variants: [{ label: 'shock', exemplarClip: false }] })))
      .toContain('taxonomy_variant_no_exemplar');
    expect(taxonomyMontageAudit({
      variants: ['shock', 'mistake', 'question', 'comparison', 'negative']
        .map((label) => ({ label, exemplarClip: true, durationSec: 2 })),
    }).issues).toEqual([]);
  });
  test('elimination list', () => {
    expect(codes(eliminationListAudit({
      items: [{ label: 'a', eliminated: true }, { label: 'b' }, { label: 'c' }],
      figuresSourced: true,
    }))).toContain('elimination_no_criterion');
    expect(eliminationListAudit({
      items: [{ label: 'a', eliminated: true, criterion: 'margin' }, { label: 'b' }, { label: 'c', eliminated: true, criterion: 'debt' }],
      figuresSourced: true,
    }).issues).toEqual([]);
  });
  test('progressive table', () => {
    expect(codes(progressiveTableAudit({
      rows: [{ label: '10y', spokenAtSec: 10, shownAtSec: 2 }, { label: '20y', spokenAtSec: 20, shownAtSec: 20 }],
      assumptionsPinned: true, figuresSourced: true,
    }))).toContain('table_row_shown_before_spoken');
    expect(progressiveTableAudit({
      rows: [{ label: '10y', spokenAtSec: 10, shownAtSec: 10 }, { label: '20y', spokenAtSec: 20, shownAtSec: 20 }],
      assumptionsPinned: true, figuresSourced: true,
    }).issues).toEqual([]);
  });
  test('claim proof window', () => {
    expect(codes(claimProofWindowAudit({ superlativeClaim: true, proofAtSec: 20 })))
      .toContain('claim_proof_window_missed');
    expect(claimProofWindowAudit({
      superlativeClaim: true, proofAtSec: 4, proofBuyerSupplied: true,
      proofCircled: true, identifiersRedacted: true,
    }).issues).toEqual([]);
  });
  test('price anchor limitation', () => {
    expect(codes(priceAnchorLimitationAudit({ pricePairFirst3s: true, pricesDatedSourced: true })))
      .toContain('tech_limitation_beat_missing');
    expect(priceAnchorLimitationAudit({
      pricePairFirst3s: true, limitationBeat: true, verdictAfterLimitation: true,
      pricesDatedSourced: true, compatibilityCard: true,
    }).issues).toEqual([]);
  });
  test('frequency band sfx', () => {
    expect(codes(frequencyBandSfxAudit({ transitions: [{ bands: ['high'] }] })))
      .toContain('sfx_transition_bands_missing');
    expect(frequencyBandSfxAudit({
      transitions: [{ bands: ['high', 'mid', 'low'] }], packFamilies: ['cinematic'],
    }).issues).toEqual([]);
  });
  test('peak pause coupling', () => {
    expect(codes(peakPauseCouplingAudit({
      beats: [{ surpriseScore: 5, pauseBeforeMs: 300 }, { surpriseScore: 5, pauseBeforeMs: 310 }, { surpriseScore: 5, pauseBeforeMs: 305 }],
    }))).toContain('comedy_no_peak_beat');
    expect(peakPauseCouplingAudit({
      beats: [{ surpriseScore: 3, pauseBeforeMs: 200 }, { surpriseScore: 4, pauseBeforeMs: 300 }, { surpriseScore: 10, pauseBeforeMs: 900 }],
    }).issues).toEqual([]);
  });
  test('knowability hook', () => {
    expect(codes(knowabilityHookAudit({ candidateAnswers: ['only one'] })))
      .toContain('hook_candidates_low');
    expect(knowabilityHookAudit({
      candidateAnswers: ['fee A', 'fee B', 'fee C'], answerWithheld: true,
    }).issues).toEqual([]);
  });
  test('bgm mood congruence', () => {
    expect(codes(bgmMoodCongruenceAudit({
      segments: [{ sceneEmotion: 'serious', bgmEmotion: 'upbeat' }],
    }))).toContain('bgm_mood_incongruent');
    expect(bgmMoodCongruenceAudit({
      segments: [{ sceneEmotion: 'serious', bgmEmotion: 'upbeat', ironicBeat: true }],
    }).issues).toEqual([]);
  });
  test('interrupt rotation', () => {
    expect(codes(interruptRotationAudit({ interrupts: ['zoom', 'zoom', 'zoom'] })))
      .toContain('interrupt_type_repeated');
    expect(interruptRotationAudit({ interrupts: ['zoom', 'sfx', 'silence', 'text'] }).issues).toEqual([]);
  });
  test('prompt block niche routing + no invented figures', () => {
    const finance = sweep20261221PromptBlock({ niche: 'finance', goal: 'leads' });
    assert.ok(finance.includes('elimination list'));
    assert.ok(finance.includes('never invent'));
    const comedy = sweep20261221PromptBlock({ niche: 'comedy sketch' });
    assert.ok(comedy.includes('peak beat'));
    assert.ok(comedy.includes('Human approval gate unchanged'));
  });
});
