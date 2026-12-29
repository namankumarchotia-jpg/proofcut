import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok(Array.isArray(v) && v.includes(e), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  audienceChoiceRiskHookAudit, blueprintSpecCardAudit,
  commercialAudioRightsGate, dopamineLadderAudit,
  indiaAsciAiAdGate, lifeWheelThreeWhysAudit,
  narrationDensityQaAudit, neverEmptyDisclosureAudit,
  oneWordVariantsRelayAudit, originalityBudgetAudit,
  rankingAuthorshipAudit, shadowingDrillAudit,
  sportsTextReversalAudit, sweep20261218PromptBlock,
  toolInFrameProofAudit, trendingAudioLifecycleAudit,
} from './techniqueSweep20261218';

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);

describe('sweep 20261218', () => {
  test('blueprint spec card from user data only', () => {
    expect(codes(blueprintSpecCardAudit({
      scenes: [{ text: 'the kitchen opens to the balcony' }],
    }))).toContain('blueprint_no_spec_card');
    expect(codes(blueprintSpecCardAudit({
      scenes: [{ text: 'bedroom', hasSpecCard: true, specSource: 'generated' }],
      hasUserSpecData: false,
    }))).toContain('blueprint_invented_specs');
    expect(blueprintSpecCardAudit({
      scenes: [{ text: 'bedroom', hasSpecCard: true, specSource: 'user' }],
      hasUserSpecData: true,
    }).issues).toEqual([]);
  });
  test('audience-choice risk hook + layer labels', () => {
    expect(codes(audienceChoiceRiskHookAudit({
      firstLine: 'here is a song', layers: [{ label: 'drums' }, {}],
    }))).toContain('risk_hook_no_constraint_first_line');
    expect(codes(audienceChoiceRiskHookAudit({
      firstLine: 'you chose the key, one take only', layers: [{}],
    }))).toContain('layer_unlabelled');
    expect(audienceChoiceRiskHookAudit({
      firstLine: 'you picked this, no retakes, live',
      layers: [{ label: 'bass' }, { label: 'keys' }],
    }).issues).toEqual([]);
  });
  test('tool-in-frame proof shot', () => {
    expect(codes(toolInFrameProofAudit({ resultClaimed: true })))
      .toContain('proof_process_not_visible');
    expect(toolInFrameProofAudit({
      resultClaimed: true, processVisible: true, toolInFrame: true,
    }).issues).toEqual([]);
  });
  test('shadowing drill gap', () => {
    expect(codes(shadowingDrillAudit({ phraseDurationSec: 3, phraseHeldOnScreen: true })))
      .toContain('shadowing_no_repeat_gap');
    expect(codes(shadowingDrillAudit({
      phraseDurationSec: 4, repeatGapSec: 1, phraseHeldOnScreen: true,
    }))).toContain('shadowing_gap_too_short');
    expect(shadowingDrillAudit({
      phraseDurationSec: 3, repeatGapSec: 3, phraseHeldOnScreen: true,
    }).issues).toEqual([]);
  });
  test('one-word variants relay', () => {
    expect(codes(oneWordVariantsRelayAudit({
      variants: [{ durationSec: 4, label: 'posh' }], voteCta: 'thanks for watching',
    }))).toContain('variant_over_2s');
    expect(codes(oneWordVariantsRelayAudit({
      variants: [{ durationSec: 1.5, label: 'posh' }],
      voteCta: 'vote for your favourite', voteOptions: ['posh', 'unseen'],
    }))).toContain('variant_vote_options_mismatch');
    expect(oneWordVariantsRelayAudit({
      variants: [
        { durationSec: 1.5, label: 'posh' }, { durationSec: 2, label: 'street' },
      ],
      voteCta: 'which one wins, vote', voteOptions: ['posh', 'street'],
    }).issues).toEqual([]);
  });
  test('sports text reversal + tag CTA', () => {
    expect(codes(sportsTextReversalAudit({
      setupText: 'nobody believed', flipText: 'nobody believed', cta: 'like and follow',
    }))).toContain('sports_no_text_reversal');
    expect(sportsTextReversalAudit({
      setupText: 'they laughed at us', flipText: 'now they watch us',
      heroShot: true, cta: 'tag your team',
    }).issues).toEqual([]);
  });
  test('dopamine ladder six levels + head fake', () => {
    const weak = dopamineLadderAudit({ levelScores: [5, 4, 1, 4, 3, 4] });
    expect(weak.weakestLevel).toBe(3);
    expect(codes(weak)).toContain('ladder_no_head_fake');
    expect(codes(dopamineLadderAudit({ levelScores: [3, 3], headFakeBeat: true })))
      .toContain('ladder_levels_unscored');
    expect(dopamineLadderAudit({
      levelScores: [4, 4, 4, 4, 4, 4], headFakeBeat: true,
    }).issues).toEqual([]);
  });
  test('LIFE wheel + 3 Whys raw hook', () => {
    const r = lifeWheelThreeWhysAudit({
      quadrants: { a: 'health', b: 'work' },
      whys: { safe: 'fitness tips', real: 'staying consistent', raw: 'i hated my own reflection' },
    });
    expect(codes(r)).toContain('life_wheel_quadrants_incomplete');
    expect(r.hookCandidate).toBe('i hated my own reflection');
    expect(lifeWheelThreeWhysAudit({
      quadrants: { a: 'h', b: 'w', c: 'f', d: 'l' },
      whys: { safe: 's', real: 'r', raw: 'raw line' }, rawUsedAsHook: true,
    }).issues).toEqual([]);
  });
  test('ranking authorship layers + licence', () => {
    expect(codes(rankingAuthorshipAudit({
      clips: [{ authoredLayers: 1, licence: 'unknown' }],
    }))).toContain('ranking_clip_under_authored');
    expect(rankingAuthorshipAudit({
      clips: [{ authoredLayers: 3, licence: 'own', sourceRecorded: true }],
    }).issues).toEqual([]);
  });
  test('trending audio lifecycle', () => {
    expect(codes(trendingAudioLifecycleAudit({ audioAgeDays: 16, attachMode: 'in_app' })))
      .toContain('trending_audio_ageing');
    expect(codes(trendingAudioLifecycleAudit({ audioAgeDays: 25, attachMode: 'baked' })))
      .toContain('trending_audio_stale_block');
    expect(trendingAudioLifecycleAudit({
      audioAgeDays: 25, evergreen: true, attachMode: 'in_app',
    }).issues).toEqual([]);
  });
  test('commercial audio rights gate', () => {
    expect(codes(commercialAudioRightsGate({
      rightsScope: 'personal', goal: 'brand ad', boostPlanned: true, crossPlatform: true,
    }))).toContain('audio_rights_commercial_reject');
    expect(commercialAudioRightsGate({
      rightsScope: 'commercial', goal: 'brand ad', boostPlanned: true,
    }).issues).toEqual([]);
  });
  test('india ASCI three buckets', () => {
    const bad = indiaAsciAiAdGate({ contentKind: 'fake testimonial from a customer' });
    expect(bad.bucket).toBe('prohibited');
    expect(codes(bad)).toContain('asci_prohibited_fake_testimonial');
    expect(indiaAsciAiAdGate({ contentKind: 'ai captions and translation' }).bucket)
      .toBe('exempt');
    const label = indiaAsciAiAdGate({
      contentKind: 'ai product demo', isPaidAd: true,
    });
    expect(label.bucket).toBe('label');
    expect(codes(label)).toContain('asci_paid_label_missing');
  });
  test('never-empty disclosure', () => {
    expect(codes(neverEmptyDisclosureAudit({}))).toContain('disclosure_empty');
    expect(codes(neverEmptyDisclosureAudit({
      containsSyntheticMedia: true, isShort: true,
    }))).toContain('disclosure_overlay_safe_zone');
    expect(neverEmptyDisclosureAudit({ containsSyntheticMedia: false }).issues).toEqual([]);
  });
  test('originality budget, threshold never invented', () => {
    expect(codes(originalityBudgetAudit({ postsLast30Days: 40 })))
      .toContain('originality_threshold_unknown');
    expect(codes(originalityBudgetAudit({
      postsLast30Days: 30, warnThreshold: 25, variants: [{ substantiveDeltas: 0 }],
    }))).toContain('variant_no_substantive_delta');
    expect(originalityBudgetAudit({
      postsLast30Days: 5, warnThreshold: 25, variants: [{ substantiveDeltas: 2 }],
    }).issues).toEqual([]);
  });
  test('narration density QA', () => {
    expect(codes(narrationDensityQaAudit({
      blackFrameSeams: 2, longestSilenceGapSec: 1.4,
      cutCount: 40, runtimeSec: 60, narrationWords: 60,
    }))).toContain('black_frame_seams');
    expect(narrationDensityQaAudit({
      blackFrameSeams: 0, longestSilenceGapSec: 0.3,
      cutCount: 15, runtimeSec: 60, narrationWords: 140,
    }).issues).toEqual([]);
  });
  test('prompt block niche rules + no invented figures', () => {
    const listing = sweep20261218PromptBlock({ niche: 'real estate listing', goal: 'sell flat' });
    assert.ok(listing.includes('blueprint'));
    assert.ok(listing.includes('never invent'));
    const brand = sweep20261218PromptBlock({ niche: 'brand', goal: 'commercial ad boost' });
    assert.ok(brand.includes('rights_scope'));
    assert.ok(brand.includes('Human approval gate unchanged'));
    const lang = sweep20261218PromptBlock({ niche: 'english language', goal: 'teach' });
    assert.ok(lang.includes('shadowing'));
  });
});
