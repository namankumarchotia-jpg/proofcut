import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok(Array.isArray(v) && v.includes(e), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  breadcrumbSplitProofAudit, characterRegistryAudit, commentMiningAudit,
  designForSendAudit, dualFrameShareAudit, dubDurationFitAudit,
  evidenceInFrameAudit, faceScreenFaceDemoAudit, gameOfSceneAudit,
  gapChartAudit, invertedContrastAudit, localisationRouterAudit,
  payoffPositioningAudit, pointerTableAudit, settingScopeAudit,
  sweep20261219PromptBlock, translationFactSheetAudit,
} from './techniqueSweep20261219';

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);
const char = (name: string, silhouette: string, palette: string) => ({
  name, archetype: 'the schemer', silhouette, palette,
  idCardOnFirstAppearance: true,
});

describe('sweep 20261219', () => {
  test('character registry + ID cards', () => {
    expect(codes(characterRegistryAudit({
      characters: [char('A', 'tall hat', 'red'), char('B', 'tall hat', 'red'),
        { name: 'C' }],
    }))).toContain('character_shared_silhouette');
    expect(codes(characterRegistryAudit({
      characters: [char('A', 'tall hat', 'red'), char('B', 'round', 'blue'),
        { ...char('C', 'square', 'green'), idCardRepeatedLater: true }],
    }))).toContain('character_id_card_repeated');
    expect(characterRegistryAudit({
      characters: [char('A', 'tall hat', 'red'), char('B', 'round', 'blue'),
        char('C', 'square', 'green')],
    }).issues).toEqual([]);
  });
  test('inverted contrast', () => {
    expect(codes(invertedContrastAudit({
      conditionALabel: 'with money', outcomeA: 'ignored', outcomeB: 'ignored',
      halfADurationSec: 20, halfBDurationSec: 18,
    }))).toContain('contrast_outcomes_not_inverted');
    expect(invertedContrastAudit({
      conditionALabel: 'with money', conditionBLabel: 'without money',
      outcomeA: 'ignored', outcomeB: 'respected',
      halfADurationSec: 20, halfBDurationSec: 10, climaxImpliedOffscreen: true,
    }).issues).toEqual([]);
  });
  test('pointer table sums to 100', () => {
    const bad = pointerTableAudit({
      beats: [{ spokenRow: 'rent', pointerRow: 'food' }],
      rows: [{ label: 'rent', percent: 60, isPriority: true },
        { label: 'food', percent: 45 }],
    });
    expect(bad.rowTotal).toBe(105);
    expect(codes(bad)).toContain('pointer_table_rows_not_100');
    expect(codes(bad)).toContain('pointer_row_mismatch');
    expect(pointerTableAudit({
      beats: [{ spokenRow: 'rent', pointerRow: 'rent' }],
      rows: [{ label: 'rent', percent: 60, isPriority: true, hasCheckmark: true },
        { label: 'food', percent: 40 }],
      source: 'caller budget sheet',
    }).issues).toEqual([]);
  });
  test('face-screen-face demo', () => {
    expect(codes(faceScreenFaceDemoAudit({
      runtimeSec: 60, faceIntroSec: 20, paywallPresent: true,
    }))).toContain('demo_paywall_hidden');
    expect(faceScreenFaceDemoAudit({
      runtimeSec: 60, faceIntroSec: 6, screenSteps: ['open', 'tap', 'result'],
      faceOutro: true, stressOrProofMoment: true,
      paywallPresent: true, paywallDisclosed: true,
    }).issues).toEqual([]);
  });
  test('breadcrumb split proof', () => {
    expect(codes(breadcrumbSplitProofAudit({
      breadcrumbNodes: [{ label: 'inbox', shownOnScreen: true },
        { label: 'export' }],
      inputOutputProof: 'cutaway',
    }))).toContain('breadcrumb_cutaway_proof');
    expect(breadcrumbSplitProofAudit({
      breadcrumbNodes: [{ label: 'inbox', shownOnScreen: true }],
      inputOutputProof: 'same_frame_split', mappingsListedBeforeDemo: true,
    }).issues).toEqual([]);
  });
  test('setting scope + overclaim', () => {
    expect(codes(settingScopeAudit({
      claim: 'track exact location of anyone', oemDependent: true,
    }))).toContain('setting_capability_overclaim');
    expect(settingScopeAudit({
      claim: 'turn on battery saver', deviceScope: 'Pixel', osScope: 'Android',
      versionScope: '14+', oemDependent: true, oemDisclaimer: true,
    }).issues).toEqual([]);
  });
  test('game of the scene', () => {
    expect(codes(gameOfSceneAudit({
      baseReality: 'office', unusualVariable: 'boss is a toddler',
      heightenBeats: ['one'], secondUnrelatedPremise: true,
    }))).toContain('game_scene_second_premise');
    expect(gameOfSceneAudit({
      baseReality: 'office', unusualVariable: 'boss is a toddler',
      heightenBeats: ['nap time', 'snack budget', 'board tantrum'],
      callbackPresent: true,
    }).issues).toEqual([]);
  });
  test('payoff positioning', () => {
    expect(codes(payoffPositioningAudit({
      runtimeSec: 60, strongestPayoffAtSec: 30,
      explanatoryLineAfterFinalPunchline: true,
    }))).toContain('payoff_strongest_too_early');
    expect(payoffPositioningAudit({
      runtimeSec: 60, strongestPayoffAtSec: 54,
    }).issues).toEqual([]);
  });
  test('gap chart caller-sourced only', () => {
    expect(codes(gapChartAudit({
      expectedSource: 'generated', actualSource: 'caller',
    }))).toContain('gap_chart_invented_series');
    expect(gapChartAudit({
      expectedSource: 'caller', actualSource: 'buyerDetail',
      source: 'caller sheet', dateLabel: 'Dec 2026', unit: 'INR',
      gapAnnotationSynced: true,
    }).issues).toEqual([]);
  });
  test('evidence in frame', () => {
    expect(codes(evidenceInFrameAudit({
      claims: [{ text: 'grew 40 percent', isNumericOrKey: true }],
    }))).toContain('claim_no_evidence_in_frame');
    expect(evidenceInFrameAudit({
      claims: [{ text: 'grew 40 percent', isNumericOrKey: true,
        citationCard: true, sourceRecorded: true }],
    }).issues).toEqual([]);
  });
  test('comment mining taxonomy + promotion', () => {
    const bad = commentMiningAudit({
      briefs: [{ promoted: true, distinctCommenters: 1 },
        { tag: 'STEAL', competitorSourced: true, replyDraft: true }],
    });
    expect(codes(bad)).toContain('comment_brief_untagged');
    expect(codes(bad)).toContain('comment_competitor_copy');
    expect(codes(bad)).toContain('comment_reply_no_human_approval');
    const good = commentMiningAudit({
      briefs: [{ tag: 'Q', distinctCommenters: 4, promoted: true,
        replyDraft: true, commenterCredited: true, humanApprovalForReply: true }],
    });
    expect(good.promotedCount).toBe(1);
    expect(good.issues).toEqual([]);
  });
  test('dual-frame share', () => {
    expect(codes(dualFrameShareAudit({ selfRelevance: 'says I am smart' })))
      .toContain('dual_frame_slot_empty');
    expect(dualFrameShareAudit({
      selfRelevance: 'says I am smart', socialRelevance: 'saves a friend money',
      goalWeightingNote: 'utility goal, social heavier',
    }).issues).toEqual([]);
  });
  test('design for the send', () => {
    expect(codes(designForSendAudit({
      cta: 'share this', goal: 'send to friends', payoffCaptionDependent: true,
    }))).toContain('send_caption_dependent_payoff');
    expect(designForSendAudit({
      recipientArchetype: 'new parent', accompanyingMessage: 'this saved our nights',
      cta: 'send to a new parent', goal: 'send',
      contextFree: true, soundOffLegible: true,
    }).issues).toEqual([]);
  });
  test('localisation router', () => {
    expect(codes(localisationRouterAudit({
      burnedTextCoverage: 0.8, route: 'dub', burnedSourceCaptions: true,
    }))).toContain('localisation_dub_over_burned_text');
    expect(localisationRouterAudit({
      burnedTextCoverage: 0.1, route: 'dub',
    }).issues).toEqual([]);
    expect(localisationRouterAudit({
      burnedTextCoverage: 0.8, route: 'separate_version',
    }).issues).toEqual([]);
  });
  test('dub duration fit', () => {
    expect(codes(dubDurationFitAudit({
      cues: [{ sourceDurationSec: 4, dubbedDurationSec: 6, overlapsNext: true,
        charsPerSecond: 30 }],
    }))).toContain('dub_speed_fit_out_of_band');
    expect(dubDurationFitAudit({
      cues: [{ sourceDurationSec: 4, dubbedDurationSec: 4.2, charsPerSecond: 15 }],
    }).issues).toEqual([]);
  });
  test('translation fact sheet', () => {
    expect(codes(translationFactSheetAudit({
      factSheet: [{ key: 'price', value: '499' }],
      versions: [{ language: 'Hindi', values: { price: '599' } }],
      niche: 'finance', autoDub: true, publishMode: 'auto',
    }))).toContain('translation_fact_mismatch');
    expect(translationFactSheetAudit({
      factSheet: [{ key: 'price', value: '499' }],
      versions: [{ language: 'Hindi', values: { price: '499' } }],
      niche: 'finance', fluentCheckPlanned: true,
      autoDub: true, publishMode: 'manual',
    }).issues).toEqual([]);
  });
  test('prompt block conditional rules + no invented figures', () => {
    const comedy = sweep20261219PromptBlock({ niche: 'comedy sketch', goal: 'laughs' });
    assert.ok(comedy.includes('unusual variable'));
    assert.ok(comedy.includes('never invent'));
    assert.ok(!comedy.includes('dual frames'));
    const send = sweep20261219PromptBlock({ niche: 'finance', goal: 'share and send' });
    assert.ok(send.includes('dual frames'));
    assert.ok(send.includes('sum to 100'));
    assert.ok(send.includes('Human approval gate unchanged'));
    const loc = sweep20261219PromptBlock({
      niche: 'finance localisation', goal: 'dub translation hindi version',
    });
    assert.ok(loc.includes('separate version'));
    assert.ok(loc.includes('fluent-speaker check'));
    const comments = sweep20261219PromptBlock({ niche: 'community', goal: 'comment replies' });
    assert.ok(comments.includes('Q/OBJ/P2/STEAL'));
  });
});
