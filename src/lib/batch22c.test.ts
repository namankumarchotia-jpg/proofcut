import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractReferenceStructure,
  type ReferenceAnalysisInput,
} from './referenceReel';
import {
  auditBlendPlan,
  blendReferenceStructures,
  planBlendedRecreation,
  type BlendSourceInput,
} from './multiReferenceBlend';
import {
  matchTrendSound,
  planTrendSoundCut,
  soundRequestFromBlend,
  type CatalogueTrackInput,
} from './trendSoundMatch';

// Batch 22C — multi-reference style blend + trend-sound matching.
// Dry fixtures only; no network/quota. Structure never content,
// trend/licence claims need evidence, approval gate on, n=1.

function referenceA(): ReferenceAnalysisInput {
  // Fast, question hook, lower-third word-stagger, 120 BPM.
  return {
    sourceUrl: 'https://www.instagram.com/reel/AAA/',
    creatorHandle: '@alpha',
    durationSec: 12,
    scenes: Array.from({ length: 6 }, (_, i) => ({
      startSec: i * 2,
      endSec: i * 2 + 2,
      captionText:
        i === 0
          ? 'Why is the zebra ledger quietly leaking?'
          : `Zebra ledger point number ${i} explained simply`,
      spokenText: `zebra ledger spoken line ${i} with distinctive wording`,
      captionPosition: 'lower_third',
      captionSizeClass: 'large',
      captionAnimation: 'word_stagger',
      textZones: ['lower_center'],
      sourceAssetId: `refA-footage-${i}`,
    })),
    beatMap: {
      bpm: 120,
      beatTimesSec: Array.from({ length: 25 }, (_, i) => i * 0.5),
      confidence: 0.9,
    },
    music: { assetId: 'refA-music', title: 'Zebra Anthem', licence: 'licence unknown' },
  };
}

function referenceB(): ReferenceAnalysisInput {
  // Slow single hold, centre static captions, 80 BPM, 4 scenes / 16s.
  return {
    sourceUrl: 'https://www.instagram.com/reel/BBB/',
    creatorHandle: '@beta',
    durationSec: 16,
    scenes: Array.from({ length: 4 }, (_, i) => ({
      startSec: i * 4,
      endSec: i * 4 + 4,
      captionText: `Quiet orchard method step ${i} in full`,
      spokenText: `quiet orchard spoken explanation ${i} at length`,
      captionPosition: 'center',
      captionSizeClass: 'medium',
      captionAnimation: 'static',
      textZones: ['center'],
      sourceAssetId: `refB-footage-${i}`,
    })),
    beatMap: {
      bpm: 80,
      beatTimesSec: Array.from({ length: 22 }, (_, i) => i * 0.75),
      confidence: 0.8,
    },
    music: { assetId: 'refB-music', title: 'Orchard Hymn', licence: 'licence unknown' },
  };
}

function referenceC(): ReferenceAnalysisInput {
  // Number hook, bottom karaoke, no beat map at all.
  return {
    sourceUrl: 'https://www.youtube.com/shorts/CCC',
    creatorHandle: '@gamma',
    durationSec: 15,
    scenes: Array.from({ length: 5 }, (_, i) => ({
      startSec: i * 3,
      endSec: i * 3 + 3,
      captionText:
        i === 0 ? '3 harbour habits that compound daily' : `Harbour habit detail ${i} shown`,
      captionPosition: 'bottom',
      captionSizeClass: 'medium',
      captionAnimation: 'karaoke',
      textZones: ['bottom_center'],
      sourceAssetId: `refC-footage-${i}`,
    })),
    music: { assetId: 'refC-music', title: 'Harbour Song', licence: 'licence unknown' },
  };
}

const sourcesAB = (): BlendSourceInput[] => [
  { id: 'A', structure: extractReferenceStructure(referenceA()) },
  { id: 'B', structure: extractReferenceStructure(referenceB()) },
];

describe('multi-reference blend', () => {
  it('blends 2 sources: weighted rhythm/caption/hook/beat, conflicts disclosed', () => {
    const blend = blendReferenceStructures(sourcesAB());
    assert.equal(blend.ok, true);
    assert.equal(blend.approvalStatus, 'pending_creator_approval');
    assert.equal(blend.autoPublish, false);
    const p = blend.profile!;
    // Equal weights: total (12+16)/2, scenes (6+4)/2, BPM (120+80)/2.
    assert.equal(p.rhythm.totalDurationSec, 14);
    assert.equal(p.rhythm.sceneCount, 5);
    assert.equal(p.beat.bpm, 100);
    assert.equal(p.beat.bpmBasis, 'weighted_blend_of_measured');
    assert.deepEqual(p.beat.bpmContributors, ['A', 'B']);
    assert.equal(
      Math.round(p.rhythm.sceneDurationsSec.reduce((a, b) => a + b, 0) * 1000),
      14000,
    );
    // Caption/hook disagreements are conflicts with a disclosed rule.
    const fields = blend.conflicts.map((c) => c.field);
    for (const f of ['captionPosition', 'captionAnimationClass', 'hookPattern', 'bpm', 'sceneCount']) {
      assert.ok(fields.includes(f), `missing conflict ${f}: ${fields}`);
    }
    const bpmConflict = blend.conflicts.find((c) => c.field === 'bpm')!;
    assert.equal(bpmConflict.resolution, 'weighted_mean');
    assert.equal(bpmConflict.values.A, '120 BPM');
    // Exact vote tie (equal weights) breaks to earliest source, disclosed.
    assert.equal(p.caption.position, 'lower_third');
    const posConflict = blend.conflicts.find((c) => c.field === 'captionPosition')!;
    assert.equal(posConflict.margin, 0);
    assert.match(posConflict.disclosure, /tie/);
    // Provenance: weights sum to 1 per dimension, licence never transfers.
    for (const s of blend.sources) {
      assert.equal(s.licenceState, 'third_party_reference_licence_unknown');
    }
    const rhythmSum = blend.sources.reduce(
      (a, s) => a + s.normalisedWeights.rhythm, 0,
    );
    assert.equal(Math.round(rhythmSum * 1000), 1000);
  });

  it('per-dimension weights: pacing from A, captions from B', () => {
    const [a, b] = sourcesAB();
    const blend = blendReferenceStructures([
      { ...a, dimensionWeights: { rhythm: 3, caption: 1 } },
      { ...b, dimensionWeights: { rhythm: 1, caption: 3 } },
    ]);
    assert.equal(blend.ok, true);
    assert.equal(blend.profile!.caption.position, 'center');
    assert.equal(blend.profile!.caption.animationClass, 'static');
    // Rhythm leans to A's 12s: (12*3+16)/4 = 13.
    assert.equal(blend.profile!.rhythm.totalDurationSec, 13);
  });

  it('no reference content anywhere in the blend output', () => {
    const blend = blendReferenceStructures([
      ...sourcesAB(),
      { id: 'C', structure: extractReferenceStructure(referenceC()) },
    ]);
    assert.equal(blend.ok, true);
    const serialised = JSON.stringify(blend);
    for (const leaked of [
      'zebra', 'Zebra', 'orchard', 'Orchard', 'harbour', 'Harbour',
      'refA-footage', 'refB-music', 'refC-music',
    ]) {
      assert.ok(!serialised.includes(leaked), `blend leaked "${leaked}"`);
    }
    assert.deepEqual(blend.blendedStructure!.auditOnly.captionTexts, []);
    assert.equal(blend.blendedStructure!.auditOnly.musicTitle, null);
    // C measured no tempo: excluded from BPM, not treated as 0.
    assert.deepEqual(blend.profile!.beat.bpmContributors, ['A', 'B']);
    assert.ok(blend.disclosures.some((d) => /excluded/.test(d)));
  });

  it('fabricates no beat map: blended tempo is derived, cut-on-beat unmeasured', () => {
    const blend = blendReferenceStructures(sourcesAB());
    const s = blend.blendedStructure!;
    assert.deepEqual(s.bgm.beatTimesSec, []);
    assert.equal(s.bgm.cutOnBeatRatio, null);
    assert.equal(s.bgm.bpmSource, 'derived_from_beats');
    assert.ok(s.scenes.every((sc) => sc.cutOnBeat === null));
    // References' own ratio is reported separately, labelled.
    assert.notEqual(blend.profile!.beat.referenceCutOnBeatRatio, null);
    assert.match(blend.profile!.beat.note, /not a measured track/);
  });

  it('missing tempo everywhere blends to null, disclosed, never assumed', () => {
    const c1 = extractReferenceStructure(referenceC());
    const c2input = referenceC();
    c2input.sourceUrl = 'https://www.youtube.com/shorts/DDD';
    const blend = blendReferenceStructures([
      { id: 'C', structure: c1 },
      { id: 'D', structure: extractReferenceStructure(c2input) },
    ]);
    assert.equal(blend.ok, true);
    assert.equal(blend.profile!.beat.bpm, null);
    assert.equal(blend.profile!.beat.bpmBasis, 'missing');
    assert.equal(blend.blendedStructure!.bgm.bpmSource, 'missing');
    assert.ok(blend.disclosures.some((d) => /not assumed/.test(d)));
  });

  it('rejects 1 source, 4 sources, duplicates and unusable structures', () => {
    const [a, b] = sourcesAB();
    assert.equal(blendReferenceStructures([a]).ok, false);
    assert.equal(
      blendReferenceStructures([a, b, a, b]).ok,
      false,
    );
    const dupUrl = blendReferenceStructures([
      a,
      { id: 'A2', structure: extractReferenceStructure(referenceA()) },
    ]);
    assert.equal(dupUrl.ok, false);
    assert.ok(dupUrl.errors.some((e) => /same reference URL/.test(e)));
    const broken = blendReferenceStructures([
      a,
      { id: 'X', structure: extractReferenceStructure({ scenes: [] }) },
    ]);
    assert.equal(broken.ok, false);
    assert.equal(broken.profile, null);
  });

  it('weight repairs are disclosed: invalid, all-zero, dominance', () => {
    const [a, b] = sourcesAB();
    const blend = blendReferenceStructures([
      { ...a, weight: 9, dimensionWeights: { caption: -2 } },
      { ...b, weight: 1, dimensionWeights: { hook: 0 } },
    ]);
    // A hook weight 9 vs B 0 -> dominance; caption invalid -> repaired.
    assert.ok(blend.disclosures.some((d) => /not a usable/.test(d)));
    assert.ok(blend.disclosures.some((d) => /effectively single-source/.test(d)));
    const zeroed = blendReferenceStructures([
      { ...a, dimensionWeights: { beat: 0 } },
      { ...b, dimensionWeights: { beat: 0 } },
    ]);
    assert.ok(zeroed.disclosures.some((d) => /All beat weights were zero/.test(d)));
    assert.equal(zeroed.profile!.beat.bpm, 100);
  });

  it('buyer target duration/scene count rescale exactly and disclose', () => {
    const blend = blendReferenceStructures(sourcesAB(), {
      targetDurationSec: 20,
      targetSceneCount: 7,
    });
    assert.equal(blend.profile!.rhythm.totalDurationSec, 20);
    assert.equal(blend.profile!.rhythm.sceneCount, 7);
    assert.equal(
      Math.round(
        blend.profile!.rhythm.sceneDurationsSec.reduce((x, y) => x + y, 0) * 1000,
      ),
      20000,
    );
    assert.ok(blend.disclosures.some((d) => /buyer's target/.test(d)));
  });

  it('is deterministic', () => {
    assert.deepEqual(
      blendReferenceStructures(sourcesAB()),
      blendReferenceStructures(sourcesAB()),
    );
  });

  it('plan + per-source audit: clean buyer material passes, copying one source blocks', () => {
    const buyer = {
      topic: 'my morning budgeting routine',
      detail: 'I save 500 rupees every week into a separate account',
      captionLines: [
        'My budgeting routine starts before coffee',
        'First I check what actually left yesterday',
        'Then the weekly transfer goes out automatically',
        'Small amounts I never have to think about',
        'That is the whole system honestly',
      ],
    };
    const clean = planBlendedRecreation(sourcesAB(), buyer);
    assert.equal(clean.blend.ok, true);
    assert.equal(clean.plan!.approvalStatus, 'pending_creator_approval');
    assert.equal(clean.plan!.autoPublish, false);
    assert.equal(clean.audit!.perSource.length, 2);
    assert.equal(clean.blocked, false);
    assert.ok(clean.audit!.maxContentSimilarity < 0.35);

    const copying = planBlendedRecreation(sourcesAB(), {
      ...buyer,
      captionLines: [
        'Why is the zebra ledger quietly leaking?',
        ...buyer.captionLines.slice(1),
      ],
    });
    assert.equal(copying.blocked, true);
    assert.equal(copying.audit!.verdict, 'reject');
    const aAudit = copying.audit!.perSource.find((p) => p.sourceId === 'A')!;
    assert.ok(aAudit.audit.flags.some((f) => f.code === 'exact_caption_copy'));
    // Audit helper agrees when called directly.
    assert.equal(
      auditBlendPlan(sourcesAB(), copying.plan!, buyer.detail).blocked,
      true,
    );
  });
});

const licensedTrack: CatalogueTrackInput = {
  id: 'lib-1',
  title: 'Calm Ledger Loop',
  lane: 'licensed_library',
  bpm: 100,
  moodTags: ['calm', 'focused'],
  nicheTags: ['finance'],
  energy: 0.4,
  durationSec: 30,
  licence: 'CC-BY 4.0',
  beatTimesSec: Array.from({ length: 41 }, (_, i) => i * 0.6),
  beatSource: 'detected',
};

const request = {
  niche: 'finance',
  moodTags: ['calm'],
  targetBpm: 100,
  cutsPerMin: 20,
  durationSec: 14,
};

describe('trend-sound matching', () => {
  it('recommends a licensed fit; licence state derived from label', () => {
    const result = matchTrendSound(request, [licensedTrack], {
      asOfDate: '2026-12-14',
    });
    assert.equal(result.ok, true);
    assert.equal(result.recommendation!.trackId, 'lib-1');
    assert.equal(result.recommendation!.action, 'embed_licensed_track');
    assert.equal(result.recommendation!.licenceState.commercialAllowed, true);
    assert.equal(result.recommendation!.trendStatus, 'unknown');
    assert.match(result.recommendation!.trendNote, /unknown/);
    assert.equal(result.approvalStatus, 'pending_creator_approval');
    assert.equal(result.autoPublish, false);
  });

  it('unknown/NC licence cannot be upgraded by caller claim; agency-ineligible', () => {
    const result = matchTrendSound(request, [
      {
        ...licensedTrack,
        id: 'mystery',
        licence: 'licence unknown',
        commercialAllowed: true,
      },
      { ...licensedTrack, id: 'nc', licence: 'CC-BY-NC 4.0', commercialAllowed: true },
    ]);
    assert.equal(result.recommendation, null);
    assert.equal(result.matches.length, 0);
    assert.equal(result.ineligible.length, 2);
    for (const m of result.ineligible) {
      assert.equal(m.licenceState.commercialAllowed, false);
      assert.equal(m.action, 'do_not_use_commercially');
      assert.ok(m.warnings.some((w) => /overridden to false/.test(w)));
    }
    assert.match(result.placeholderInstruction!, /licensed-library/);
  });

  it('personal mode keeps unknown-licence eligible but never licensed', () => {
    const result = matchTrendSound(
      { ...request, mode: 'personal' },
      [{ ...licensedTrack, licence: 'licence unknown' }],
    );
    assert.equal(result.matches.length, 1);
    assert.equal(result.matches[0].licenceState.commercialAllowed, false);
    assert.equal(result.matches[0].action, 'buyer_confirm_rights_before_use');
  });

  it('platform lane: attested = add-in-app only; unattested/agency ineligible', () => {
    const platform: CatalogueTrackInput = {
      ...licensedTrack,
      id: 'plat-1',
      lane: 'platform_audio_library',
      licence: 'CC0 1.0',
      commercialAllowed: true,
      attestation: { platform: 'Instagram', attestedAt: '2026-12-13' },
    };
    const agency = matchTrendSound(request, [platform]);
    assert.equal(agency.matches.length, 0);
    assert.equal(agency.ineligible[0].action, 'add_in_app_only');
    assert.equal(agency.ineligible[0].licenceState.commercialAllowed, false);
    assert.equal(agency.ineligible[0].licenceState.embeddable, false);
    assert.ok(agency.ineligible[0].warnings.some((w) => /conflicts/.test(w)));

    // Batch 67 flip: attestation freshness needs asOfDate; without
    // it the platform track is ineligible (batch66 hunt).
    const noAsOf = matchTrendSound({ ...request, mode: 'personal' }, [platform]);
    assert.equal(noAsOf.matches.length, 0);
    const personal = matchTrendSound({ ...request, mode: 'personal' }, [platform],
      { asOfDate: '2026-12-14' });
    assert.equal(personal.matches.length, 1);
    assert.match(personal.matches[0].licenceState.note, /add this sound in-app/i);

    const unattested = matchTrendSound(
      { ...request, mode: 'personal' },
      [{ ...platform, attestation: null }],
    );
    assert.equal(unattested.matches.length, 0);
    assert.ok(
      unattested.ineligible[0].ineligibilityReasons.some((r) =>
        /attestation/.test(r),
      ),
    );
  });

  it('trend claim without dated source is rejected, earns no bonus', () => {
    const result = matchTrendSound(request, [
      {
        ...licensedTrack,
        title: 'Viral Trending Sound 2026',
        trendClaim: { claim: 'trending' },
      },
    ], { asOfDate: '2026-12-14' });
    const m = result.matches[0];
    assert.equal(m.trendStatus, 'claim_rejected_no_evidence');
    assert.equal(m.breakdown.trendBonus, 0);
    assert.match(m.trendNote, /must not be presented as trending/);
  });

  it('evidenced fresh trend: sourced past-tense wording + small bonus', () => {
    const track: CatalogueTrackInput = {
      ...licensedTrack,
      trendClaim: {
        claim: 'trending',
        source: 'Instagram audio page (buyer screenshot)',
        platform: 'Instagram',
        observedAt: '2026-12-10',
        metric: '12k reels',
      },
    };
    const fresh = matchTrendSound(request, [track], { asOfDate: '2026-12-14' });
    assert.equal(fresh.matches[0].trendStatus, 'evidenced');
    assert.equal(fresh.matches[0].breakdown.trendBonus, 0.05);
    assert.match(fresh.matches[0].trendNote, /Reported trending by/);
    assert.match(fresh.matches[0].trendNote, /not a live claim/);

    const stale = matchTrendSound(request, [track], { asOfDate: '2027-03-01' });
    assert.equal(stale.matches[0].trendStatus, 'stale_evidence');
    assert.equal(stale.matches[0].breakdown.trendBonus, 0);

    const future = matchTrendSound(request, [track], { asOfDate: '2026-12-01' });
    assert.equal(future.matches[0].trendStatus, 'claim_rejected_no_evidence');

    // Batch 67 flip: no asOfDate = freshness unchecked = claim
    // rejected, never evidenced (batch66 hunt).
    const unchecked = matchTrendSound(request, [track]);
    assert.equal(unchecked.matches[0].trendStatus, 'claim_rejected_no_evidence');
    assert.equal(unchecked.matches[0].breakdown.trendBonus, 0);
    assert.match(unchecked.matches[0].trendNote, /freshness unchecked/i);
  });

  it('fit cannot outrank ineligibility; floor refuses weak matches', () => {
    const perfectButUnlicensed: CatalogueTrackInput = {
      ...licensedTrack,
      id: 'perfect-unlicensed',
      licence: 'licence unknown',
    };
    const weakLicensed: CatalogueTrackInput = {
      id: 'weak',
      title: 'Off-topic drone',
      lane: 'licensed_library',
      bpm: 60,
      moodTags: ['dark'],
      nicheTags: ['horror'],
      energy: 0.1,
      durationSec: 30,
      licence: 'CC0 1.0',
    };
    const result = matchTrendSound(request, [perfectButUnlicensed, weakLicensed]);
    assert.equal(result.ineligible[0].trackId, 'perfect-unlicensed');
    assert.equal(result.recommendation, null); // weak fit below floor
    assert.ok(result.disclosures.some((d) => /below the .* floor/.test(d)));
  });

  it('missing BPM renormalises weights; half-time BPM still fits', () => {
    const noBpm = matchTrendSound(request, [{ ...licensedTrack, bpm: null }]);
    assert.equal(noBpm.matches[0].breakdown.bpm, null);
    assert.equal(noBpm.matches[0].breakdown.weightsUsed.bpm, undefined);
    assert.ok(noBpm.matches[0].warnings.some((w) => /renormalised/.test(w)));

    const halfTime = matchTrendSound(request, [{ ...licensedTrack, bpm: 50 }]);
    assert.equal(halfTime.matches[0].breakdown.bpm, 1);
  });

  it('empty/duplicate/junk catalogue handled honestly', () => {
    const empty = matchTrendSound(request, []);
    assert.equal(empty.recommendation, null);
    assert.match(empty.placeholderInstruction!, /~100 BPM/);
    const dup = matchTrendSound(request, [
      licensedTrack,
      licensedTrack,
      { id: '', title: '', lane: 'unknown' },
    ]);
    assert.equal(dup.matches.length, 1);
    assert.ok(dup.disclosures.some((d) => /Duplicate catalogue id/.test(d)));
    assert.ok(dup.disclosures.some((d) => /dropped/.test(d)));
  });

  it('blend profile feeds the sound request (tempo/pacing from references)', () => {
    const blend = blendReferenceStructures(sourcesAB());
    const req = soundRequestFromBlend(blend, {
      niche: 'finance',
      moodTags: ['calm'],
    });
    assert.equal(req.targetBpm, 100);
    assert.equal(req.durationSec, 14);
    const result = matchTrendSound(req, [licensedTrack], {
      asOfDate: '2026-12-14',
    });
    assert.equal(result.recommendation!.trackId, 'lib-1');
  });

  it('beat-map handoff: timestamps sync, BPM-only estimated, neither honest', () => {
    const clips = [{ id: 'clip-1', durationSec: 14 }];
    const withBeats = matchTrendSound(request, [licensedTrack]).matches[0];
    const synced = planTrendSoundCut(withBeats, clips);
    assert.equal(synced.cutPlan.beatEvidence, 'timestamps');
    assert.notEqual(synced.cutPlan.cutOnBeatRatio, null);
    assert.equal(synced.autoPublish, false);

    const bpmOnly = matchTrendSound(request, [
      { ...licensedTrack, beatTimesSec: [], beatSource: 'none' },
    ]).matches[0];
    const estimated = planTrendSoundCut(bpmOnly, clips);
    assert.equal(estimated.cutPlan.beatEvidence, 'bpm_grid_estimated');
    assert.ok(estimated.disclosures.some((d) => /anchored at 0s/.test(d)));

    const beatless = matchTrendSound(request, [
      { ...licensedTrack, bpm: null, beatTimesSec: [], beatSource: 'none' },
    ]).matches[0];
    const honest = planTrendSoundCut(beatless, clips, {
      templateRhythmSec: [2, 3, 2, 3],
    });
    assert.equal(honest.cutPlan.beatEvidence, 'none');
    assert.equal(honest.cutPlan.cutOnBeatRatio, null);
    assert.ok(honest.disclosures.some((d) => /NOT beat-synced/.test(d)));
  });
});

describe('batch45 trend-sound owner fixes', () => {
  it('licence tail past char 200 is read in full, never truncated into clearance', () => {
    const padded = `CC BY 4.0 ${' '.repeat(190)}non-commercial do not sell`;
    const r = matchTrendSound(request, [{ ...licensedTrack, licence: padded }],
      { asOfDate: '2026-12-14' });
    assert.equal(r.recommendation, null);
    assert.equal(r.ineligible[0].licenceState.commercialAllowed, false);
    assert.equal(r.ineligible[0].licenceState.licenceLabel, padded.trim());
    assert.notEqual(r.ineligible[0].action, 'embed_licensed_track');
  });

  it('exact booleans and fitFloor > 0 fail closed', () => {
    const platform = {
      ...licensedTrack, id: 'plat-x', lane: 'platform_audio_library' as const,
      licence: 'CC0 1.0',
      attestation: { platform: 'Instagram', attestedAt: '2026-12-13' },
    };
    const stringLane = matchTrendSound(
      { ...request, mode: 'personal', requireCommercial: false, allowPlatformLane: 'false' } as never,
      [platform], { asOfDate: '2026-12-14' });
    assert.equal(stringLane.ok, false);
    assert.equal(stringLane.recommendation, null);
    const zero = matchTrendSound({ niche: 'finance' },
      [{ ...licensedTrack, id: 'zero-fit', nicheTags: ['cooking'], moodTags: ['dark'] }],
      { fitFloor: 0 });
    assert.equal(zero.ok, false);
    assert.equal(zero.recommendation, null);
  });

  it('bidi/sensitive title and trend source are refused, never echoed', () => {
    const r = matchTrendSound(request, [{
      ...licensedTrack, title: 'finance \u202e9876543210',
      trendClaim: {
        claim: 'trending', source: 'call 9876543210', platform: 'IG',
        observedAt: '2026-12-10',
      },
    }], { asOfDate: '2026-12-14' });
    assert.equal(r.recommendation, null);
    assert.ok(!JSON.stringify(r).includes('9876543210'));
    assert.ok(!JSON.stringify(r).includes('\u202e'));
  });

  it('null/corrupt inputs degrade instead of throwing', () => {
    assert.equal(matchTrendSound(null as never, null as never, null as never).ok, false);
    assert.equal(planTrendSoundCut(null as never, []).autoPublish, false);
    assert.equal(planTrendSoundCut(null as never, []).approvalStatus,
      'pending_creator_approval');
    assert.equal(soundRequestFromBlend(null as never, null as never).niche, '');
    const big = matchTrendSound(request,
      Array.from({ length: 201 }, (_, i) => ({ ...licensedTrack, id: `t-${i}` })));
    assert.equal(big.ok, false);
    assert.equal(big.recommendation, null);
  });
});
