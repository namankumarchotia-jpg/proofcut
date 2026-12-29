import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok(Array.isArray(v) && v.includes(e), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  aiLabelGate, audioMemeAudit, breatheAfterPeakAudit, dialogueBedAudit,
  eyeTraceAudit, hardestCaseClaimAudit, hdrIngestGate, landmarkOfferAudit,
  layeringSequenceAudit, listingSpecPlan, memeInsertPlan, modelReplyAudit,
  referenceShotMatchAudit, remixOpeningPlan, sweep20261217PromptBlock,
  titleFieldAudit, transportationArcAudit,
} from './techniqueSweep20261217';

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);

describe('sweep 20261217', () => {
  test('layering tags + disclosure', () => {
    expect(codes(layeringSequenceAudit({
      steps: [{ name: 'serum' }, { name: 'cream', condition: 'while still wet' }],
      isReview: true,
    }))).toContain('layering_step_no_condition');
    expect(layeringSequenceAudit({
      steps: [
        { name: 'serum', condition: 'on damp skin', endState: 'tacky' },
        { name: 'cream', condition: 'while tacky, seal last' },
      ],
      isReview: true, disclosureBeforeProduct: true,
    }).issues).toEqual([]);
  });
  test('hardest-case claim casting', () => {
    expect(codes(hardestCaseClaimAudit({ claim: 'invisible on all skin', testCase: 'fair skin' })))
      .toContain('claim_easy_case_only');
    expect(hardestCaseClaimAudit({
      claim: 'invisible on all skin', testCase: 'hardest case deepest skin tone',
      claimShownBeforeTest: true,
    }).issues).toEqual([]);
  });
  test('listing mismatch blocks, modes', () => {
    const bad = listingSpecPlan({
      voiceNumbers: { price: 5000000 }, captionNumbers: { price: 4500000 },
      specStripInFirst3s: true,
    });
    expect(codes(bad)).toContain('listing_spec_mismatch');
    expect(bad.mode).toBe('completeness');
    const lead = listingSpecPlan({ goal: 'lead generation dm funnel' });
    expect(lead.mode).toBe('withhold_for_leads');
    expect(codes(lead)).toContain('withheld_price_no_reply_template');
    expect(listingSpecPlan({
      voiceNumbers: { price: 5000000 }, captionNumbers: { price: 5000000 },
      onScreenNumbers: { price: 5000000 }, specStripInFirst3s: true,
    }).issues).toEqual([]);
  });
  test('landmark offer stack', () => {
    expect(codes(landmarkOfferAudit({
      locationText: '12 MG Road', offers: [{ kind: 'threshold' }],
    }))).toContain('location_address_only');
    expect(landmarkOfferAudit({
      locationText: 'opposite the government hospital, Jatani',
      offers: [
        { kind: 'universal', condition: 'opening week' },
        { kind: 'threshold', condition: 'bill over threshold set by owner' },
        { kind: 'occasion', condition: 'birthday pre-booking' },
      ],
    }).issues).toEqual([]);
  });
  test('meme taxonomy + flash cap + audio palette', () => {
    expect(memeInsertPlan({ job: 'relabel scene roles', licenceRecorded: true }).kind)
      .toBe('diy_labelled');
    expect(codes(memeInsertPlan({ job: 'punctuation flash', flashPerSec: 6, licenceRecorded: true })))
      .toContain('meme_flash_over_safety_cap');
    expect(codes(audioMemeAudit({ processedLines: 9, runtimeSec: 30, peakDbfs: -0.2 })))
      .toContain('audio_meme_clipping');
    expect(audioMemeAudit({ processedLines: 2, runtimeSec: 30, peakDbfs: -3 }).issues).toEqual([]);
  });
  test('shot match + HDR gate', () => {
    expect(codes(referenceShotMatchAudit({
      heroBrightness: 0.5, heroWhiteBalanceK: 5600,
      clips: [{ brightness: 0.85, whiteBalanceK: 7000 }],
    }))).toContain('shot_brightness_mismatch');
    expect(hdrIngestGate({ transferFunction: 'HLG' }).needsToneMap).toBe(true);
    expect(codes(hdrIngestGate({ transferFunction: 'HLG' }))).toContain('hdr_not_tone_mapped');
    expect(hdrIngestGate({ transferFunction: 'HLG', toneMappedBeforeGrade: true }).issues).toEqual([]);
    expect(hdrIngestGate({ transferFunction: 'rec709' }).issues).toEqual([]);
  });
  test('eye trace + breathe hold', () => {
    expect(codes(eyeTraceAudit({ cuts: [{ fromX: 0.1, fromY: 0.2, toX: 0.9, toY: 0.8 }] })))
      .toContain('eye_trace_large_jump');
    expect(eyeTraceAudit({ cuts: [{ fromX: 0.5, fromY: 0.4, toX: 0.55, toY: 0.42 }] }).issues).toEqual([]);
    expect(codes(breatheAfterPeakAudit({ beats: [
      { kind: 'punchline', holdSec: 0 }, { kind: 'fact', newInfo: true },
    ] }))).toContain('peak_no_breathe_hold');
    expect(breatheAfterPeakAudit({ beats: [
      { kind: 'reveal', holdSec: 1 }, { kind: 'fact', newInfo: true },
    ] }).issues).toEqual([]);
  });
  test('title field rules', () => {
    expect(codes(titleFieldAudit({ title: 'A very long flat title about my morning routine and everything in it today' })))
      .toContain('title_over_char_budget');
    expect(titleFieldAudit({
      title: 'Why your sunscreen leaves a cast',
      alternateTitle: 'Stop buying invisible sunscreen blind',
    }).issues).toEqual([]);
  });
  test('remix opening ownership', () => {
    const stitch = remixOpeningPlan({ needsSetupOnly: true, borrowedSec: 6 });
    expect(stitch.route).toBe('stitch');
    expect(codes(stitch)).toContain('stitch_no_own_hook');
    expect(remixOpeningPlan({ needsSetupOnly: true, borrowedSec: 2, ownHookFirstFrame: true }).issues)
      .toEqual([]);
    expect(remixOpeningPlan({}).route).toBe('rebuild');
  });
  test('model reply seeding', () => {
    expect(codes(modelReplyAudit({ prompt: 'Thoughts?', ctaCount: 3 })))
      .toContain('comment_no_model_reply');
    expect(modelReplyAudit({
      prompt: 'Rate it 1-10 and name one change',
      modelReply: '8 - less sugar next time', ctaCount: 1,
    }).issues).toEqual([]);
  });
  test('transportation arc', () => {
    expect(codes(transportationArcAudit({
      goal: 'persuade', beats: [{ kind: 'claim' }], endingKind: 'lesson tag',
    }))).toContain('lesson_tag_ending');
    expect(transportationArcAudit({
      goal: 'persuade',
      beats: [{ kind: 'event', hasPerson: true }, { kind: 'turn' }],
      endingKind: 'resolution beat',
    }).issues).toEqual([]);
  });
  test('ai label gate + dialogue bed', () => {
    const gate = aiLabelGate({
      assets: [{ kind: 'person', realistic: true, aiGenerated: true }],
      platforms: ['instagram', 'youtube'],
    });
    expect(gate.labelRequiredFor).toEqual(['instagram', 'youtube']);
    expect(codes(gate)).toContain('ai_metadata_stripped');
    expect(aiLabelGate({
      assets: [{ kind: 'caption', realistic: false, aiGenerated: true }],
      platforms: ['instagram'], metadataPreserved: true,
    }).issues).toEqual([]);
    const audio = dialogueBedAudit({ dialogueDb: -18, bedDb: -21, dialogueRangeDb: 22 });
    expect(audio.ratioDb).toBe(3);
    expect(codes(audio)).toContain('dialogue_bed_ratio_low');
    expect(dialogueBedAudit({ dialogueDb: -16, bedDb: -24, dialogueRangeDb: 12 }).issues).toEqual([]);
  });
  test('prompt block niche rules + no invented figures', () => {
    const block = sweep20261217PromptBlock({ niche: 'skincare', goal: 'review' });
    assert.ok(block.includes('hardest case'));
    assert.ok(block.includes('never invent'));
    assert.ok(block.includes('Human approval gate unchanged'));
    const local = sweep20261217PromptBlock({ niche: 'cafe local business', goal: 'offers' });
    assert.ok(local.includes('landmark'));
  });
});
