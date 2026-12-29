import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  FAILURE_FALLBACK_LADDER,
  FIRST_THREE_WEIGHTS,
  auditFailureFloor,
  auditFirstThreeSeconds,
  fallbackForFailureMode,
  type FailureModeId,
  type FirstThreeInput,
  type FloorRunRecord,
} from './failureFloor';

// Batch 14 lane C — failure-mode floors + first-3-seconds.
// Pure deterministic tests: no provider calls, no quota, no live run.
// Fixtures mirror the observed catastrophic shapes (no BGM voice-only,
// hook 3 masked channels, stance 3/5, creator/premise absent,
// timeout holes) and a floor-meeting run.

const GOOD_RUN: FloorRunRecord = {
  shape: 'verdict_5',
  hook: '₹40,000 sat idle for a year',
  scene1: {
    voiceoverLine: 'I kept forty thousand rupees idle',
    onScreenCaption: '₹40,000 idle, zero earned',
    visualDescription: 'hands flipping a passbook, cash beside the idle balance',
    visualKind: 'premise',
  },
  scenes: [
    { durationSec: 2.4, visualKind: 'premise', caption: '₹40,000 idle, zero earned', hasMotion: true },
    { durationSec: 2.4, visualKind: 'proof', caption: 'the passbook shows it plainly' },
    { durationSec: 2.4, visualKind: 'stock', caption: 'inflation eats idle cash' },
    { durationSec: 2.4, visualKind: 'text_card', caption: 'idle cash is a slow loss' },
    { durationSec: 2.4, visualKind: 'text_card', caption: 'move it or lose it' },
  ],
  bgm: { present: true, bpm: 94, mood: 'calm', duckGain: 0.08, hasVoice: true },
  stance: { verdictLines: 4, totalLines: 5 },
  durationSec: 12,
  loudnessLufs: -15,
  // Batch 17: only measured LUFS passes; fixture states provenance.
  loudnessSource: 'measured',
};

const CATASTROPHIC_RUN: FloorRunRecord = {
  shape: 'verdict_5',
  hook: '5 reasons to save money',
  scene1: {
    voiceoverLine: 'Here are some tips for saving money today',
    onScreenCaption: 'saving tips',
    visualDescription: 'a person thinking about money',
    visualKind: 'stock',
  },
  scenes: [
    { durationSec: 4, visualKind: 'stock', caption: 'saving tips' },
    { durationSec: 3, visualKind: 'pure_black', caption: null },
    { durationSec: 4, visualKind: 'stock', caption: '' },
    { durationSec: 4, visualKind: 'placeholder', caption: 'more tips here' },
  ],
  bgm: { present: false },
  stance: { verdictLines: 3, totalLines: 5, disclosed: false },
  durationSec: 90,
  loudnessLufs: null,
};

describe('failure floor guarantee audit', () => {
  it('good fixture meets every guarantee', () => {
    const audit = auditFailureFloor(GOOD_RUN);
    assert.equal(audit.floorMet, true, audit.note);
    assert.deepEqual(audit.failing, []);
    assert.deepEqual(audit.catastrophic, []);
    assert.equal(audit.recommendation, 'floor_met');
    for (const g of audit.guarantees) {
      assert.equal(g.pass, true, `${g.id}: ${g.evidence}`);
      assert.equal(g.severity, 'none');
      assert.equal(g.fallbackAction, '');
    }
    assert.match(audit.note, /Failure floor PASS/);
    assert.match(audit.label, /not a quality judge/);
  });

  it('catastrophic fixture fails the floor with the right fallbacks', () => {
    const audit = auditFailureFloor(CATASTROPHIC_RUN);
    assert.equal(audit.floorMet, false);
    assert.equal(audit.recommendation, 'apply_fallback_before_approval');
    assert.deepEqual(
      [...audit.failing].sort(),
      [
        'audible_bed_or_disclosed_silence',
        'captions_present',
        'duration_band',
        'loudness_band',
        'no_pure_black_long_scenes',
        'scene1_stake_visual_or_hook_card',
        'stance_disclosed',
      ].sort()
    );
    // Catastrophic severities: the average-killers.
    assert.deepEqual(
      [...audit.catastrophic].sort(),
      [
        'audible_bed_or_disclosed_silence',
        'captions_present',
        'no_pure_black_long_scenes',
        'scene1_stake_visual_or_hook_card',
      ].sort()
    );
    const byId = new Map(audit.guarantees.map((g) => [g.id, g]));
    for (const g of audit.guarantees) {
      assert.ok(g.fallbackAction.length > 20, `${g.id} needs an exact fallback`);
      assert.ok(g.evidence.length > 0, `${g.id} needs evidence`);
    }
    // Failures map onto the ladder where a ladder entry owns them.
    assert.equal(byId.get('audible_bed_or_disclosed_silence')!.failureModeId, 'no_bgm');
    assert.equal(byId.get('scene1_stake_visual_or_hook_card')!.failureModeId, 'no_premise');
    assert.equal(byId.get('no_pure_black_long_scenes')!.failureModeId, 'download_timeout');
    assert.equal(byId.get('stance_disclosed')!.failureModeId, 'no_quota');
    assert.match(byId.get('audible_bed_or_disclosed_silence')!.fallbackAction, /already-licensed workspace track/);
    assert.match(byId.get('scene1_stake_visual_or_hook_card')!.fallbackAction, /hook card/);
    assert.match(byId.get('captions_present')!.evidence, /scene\(s\) 2, 3/);
    assert.match(byId.get('stance_disclosed')!.evidence, /3\/5/);
    assert.match(byId.get('loudness_band')!.evidence, /unmeasured/);
    assert.match(audit.note, /Failure floor FAIL/);
  });

  it('disclosed silence-by-design passes the bed guarantee; undisclosed does not', () => {
    const disclosed = auditFailureFloor({
      ...GOOD_RUN,
      bgm: { present: false, silenceByDesign: true, silenceDisclosed: true },
    });
    assert.equal(
      disclosed.guarantees.find((g) => g.id === 'audible_bed_or_disclosed_silence')!.pass,
      true
    );
    const undisclosed = auditFailureFloor({
      ...GOOD_RUN,
      bgm: { present: false, silenceByDesign: true, silenceDisclosed: false },
    });
    const bed = undisclosed.guarantees.find(
      (g) => g.id === 'audible_bed_or_disclosed_silence'
    )!;
    assert.equal(bed.pass, false);
    assert.equal(bed.severity, 'catastrophic');
  });

  it('a bed that buries the voice fails as major, not catastrophic', () => {
    const audit = auditFailureFloor({
      ...GOOD_RUN,
      bgm: { present: true, duckGain: 0.5, hasVoice: true },
    });
    const bed = audit.guarantees.find(
      (g) => g.id === 'audible_bed_or_disclosed_silence'
    )!;
    assert.equal(bed.pass, false);
    assert.equal(bed.severity, 'major');
    assert.match(bed.fallbackAction, /Re-duck/);
    assert.equal(audit.recommendation, 'disclose_and_fallback_recommended');
  });

  it('below-floor stance passes only when disclosed (3/5 shape)', () => {
    const silent = auditFailureFloor({
      ...GOOD_RUN,
      stance: { verdictLines: 3, totalLines: 5, disclosed: false },
    });
    assert.equal(
      silent.guarantees.find((g) => g.id === 'stance_disclosed')!.pass,
      false
    );
    const disclosed = auditFailureFloor({
      ...GOOD_RUN,
      stance: { verdictLines: 3, totalLines: 5, disclosed: true },
    });
    const stance = disclosed.guarantees.find((g) => g.id === 'stance_disclosed')!;
    assert.equal(stance.pass, true);
    assert.match(stance.evidence, /below floor but disclosed/);
  });

  it('hook card with a buyer stake line satisfies scene 1; generic card does not', () => {
    const card = auditFailureFloor({
      ...GOOD_RUN,
      hook: '5 reasons to save money',
      scene1: {
        ...GOOD_RUN.scene1,
        visualKind: 'hook_card',
        visualDescription: 'designed hook card',
        hookCardText: '₹40,000 idle, zero earned',
      },
    });
    assert.equal(
      card.guarantees.find((g) => g.id === 'scene1_stake_visual_or_hook_card')!.pass,
      true
    );
    const genericCard = auditFailureFloor({
      ...GOOD_RUN,
      hook: '5 reasons to save money',
      scene1: {
        ...GOOD_RUN.scene1,
        visualKind: 'hook_card',
        visualDescription: 'designed hook card',
        hookCardText: 'saving tips',
      },
    });
    assert.equal(
      genericCard.guarantees.find((g) => g.id === 'scene1_stake_visual_or_hook_card')!
        .pass,
      false
    );
  });

  it('near-black measured luminance and duration override are honoured', () => {
    const dark = auditFailureFloor({
      ...GOOD_RUN,
      scenes: GOOD_RUN.scenes.map((s, i) =>
        i === 2 ? { ...s, meanLuminance: 0.01 } : s
      ),
    });
    assert.equal(
      dark.guarantees.find((g) => g.id === 'no_pure_black_long_scenes')!.pass,
      false
    );
    const overridden = auditFailureFloor(
      { ...GOOD_RUN, durationSec: 90 },
      { durationBandSec: [60, 120] }
    );
    assert.equal(
      overridden.guarantees.find((g) => g.id === 'duration_band')!.pass,
      true
    );
  });
});

describe('fallback ladder spec', () => {
  const EXPECTED: FailureModeId[] = [
    'no_bgm',
    'no_premise',
    'no_creator',
    'no_quota',
    'download_timeout',
    'no_buyer_detail',
  ];

  it('every known failure mode maps to a designed honest fallback', () => {
    assert.deepEqual(
      FAILURE_FALLBACK_LADDER.map((e) => e.id).sort(),
      [...EXPECTED].sort()
    );
    for (const id of EXPECTED) {
      const entry = fallbackForFailureMode(id);
      assert.ok(entry.trigger.length > 20, id);
      assert.ok(entry.designedFallback.length >= 2, id);
      for (const step of entry.designedFallback) assert.ok(step.length > 20, id);
      assert.ok(entry.disclosureText.length > 40, id);
      assert.ok(entry.neverDo.length > 20, id);
      assert.ok(entry.subScoreFloorImpact.length >= 1, id);
      for (const impact of entry.subScoreFloorImpact) {
        // Every number is a labelled n=1 estimate with its basis.
        assert.match(impact.label, /n=1/);
        assert.match(impact.label, /not a score prediction/);
        assert.ok(impact.observedBasis.length > 40, id);
        if (impact.estimatedFloorWithFallback !== null) {
          assert.ok(
            impact.estimatedFloorWithFallback >= 0 &&
              impact.estimatedFloorWithFallback <= 10,
            id
          );
        }
      }
    }
  });

  it('ladder floors match the observed trajectory anchors', () => {
    const sound = fallbackForFailureMode('no_bgm').subScoreFloorImpact[0];
    assert.equal(sound.subScore, 'sound');
    assert.equal(sound.estimatedFloorWithFallback, 6); // B11/B12 no-BGM sound
    assert.match(sound.observedBasis, /sound 7[\s\S]*sound 6/);

    const timeout = fallbackForFailureMode('download_timeout')
      .subScoreFloorImpact[0];
    assert.equal(timeout.subScore, 'overall');
    assert.equal(timeout.estimatedFloorWithFallback, 5.8); // completed-reel floor
    assert.match(timeout.observedBasis, /no reel and no score/);

    // No quota: no honest number exists, so none is invented.
    const quota = fallbackForFailureMode('no_quota').subScoreFloorImpact[0];
    assert.equal(quota.estimatedFloorWithFallback, null);

    const creator = fallbackForFailureMode('no_creator');
    assert.match(creator.trigger, /0\/6/);
    assert.match(creator.designedFallback.join(' '), /shot list/);

    assert.throws(() => fallbackForFailureMode('nope' as FailureModeId));
  });
});

const BAD_OPENING: FirstThreeInput = {
  shape: 'verdict_5',
  hook: '5 reasons to save money',
  scene1: {
    voiceoverLine: 'Here are some tips for saving money today',
    onScreenCaption: 'saving tips',
    visualDescription: 'a person thinking about money',
    visualKind: 'stock',
  },
  scenes: [{ durationSec: 5, visualKind: 'stock', caption: 'saving tips' }],
};

const GOOD_OPENING: FirstThreeInput = {
  shape: 'verdict_5',
  hook: '₹40,000 sat idle for a year',
  scene1: {
    voiceoverLine: 'I kept forty thousand rupees idle',
    onScreenCaption: '₹40,000 idle, zero earned',
    visualDescription: 'hands flipping a passbook, cash beside the idle balance',
    visualKind: 'premise',
  },
  scenes: [
    { durationSec: 2.4, visualKind: 'premise', caption: '₹40,000 idle, zero earned', hasMotion: true },
    { durationSec: 2.4, visualKind: 'proof', caption: 'the passbook shows it plainly' },
  ],
  coverBoxes: [{ label: 'hook text', y: 700, height: 200 }],
  captionBox: { x: 140, y: 1100, width: 700, height: 120 },
};

describe('first-3-seconds audit proxy', () => {
  it('weights sum to 10 and the proxy is labelled not-a-judge-score', () => {
    const total = Object.values(FIRST_THREE_WEIGHTS).reduce((a, b) => a + b, 0);
    assert.equal(total, 10);
    const audit = auditFirstThreeSeconds(GOOD_OPENING);
    assert.match(audit.label, /AUDIT PROXY/);
    assert.match(audit.label, /not a judge score/);
    assert.match(audit.shapeNote, /verdict_5/);
  });

  it('good opening scores 10 with no ranked fixes', () => {
    const audit = auditFirstThreeSeconds(GOOD_OPENING);
    assert.equal(audit.proxyScore, 10, JSON.stringify(audit.checks, null, 2));
    assert.deepEqual(audit.rankedFixes, []);
    for (const c of audit.checks) assert.equal(c.pass, true, `${c.id}: ${c.evidence}`);
  });

  it('bad opening fails with fixes ranked by impact (cover last)', () => {
    const audit = auditFirstThreeSeconds(BAD_OPENING);
    assert.ok(audit.proxyScore < 5, `proxy ${audit.proxyScore}`);
    assert.ok(audit.rankedFixes.length >= 5);
    const impacts = audit.rankedFixes.map((f) => f.impact);
    assert.deepEqual(impacts, [...impacts].sort((a, b) => b - a));
    assert.equal(audit.rankedFixes[audit.rankedFixes.length - 1].id, 'cover_grid_safe');
    for (const fix of audit.rankedFixes) assert.ok(fix.fix.length > 20, fix.id);
    // Absent cover geometry is an honest fail, never assumed safe.
    const cover = audit.checks.find((c) => c.id === 'cover_grid_safe')!;
    assert.equal(cover.pass, false);
    assert.match(cover.evidence, /unmeasured/);
  });

  it('long_scenes boundary misses 3s; explicit mid-scene interrupt passes', () => {
    const longScenes: FirstThreeInput = {
      ...GOOD_OPENING,
      shape: 'long_scenes',
      scenes: [
        { durationSec: 3.2, visualKind: 'premise', caption: '₹40,000 idle, zero earned', hasMotion: true },
        { durationSec: 3.2, visualKind: 'proof', caption: 'the passbook shows it plainly' },
      ],
    };
    const missed = auditFirstThreeSeconds(longScenes);
    assert.equal(
      missed.checks.find((c) => c.id === 'pattern_interrupt_by_3s')!.pass,
      false
    );
    const explicit = auditFirstThreeSeconds({
      ...longScenes,
      patternInterruptAtSec: 2.8,
    });
    assert.equal(
      explicit.checks.find((c) => c.id === 'pattern_interrupt_by_3s')!.pass,
      true
    );
    assert.ok(explicit.proxyScore > missed.proxyScore);
  });

  it('scoring is monotonic: fixing any check never lowers the proxy', () => {
    const fixes: Array<[string, (i: FirstThreeInput) => FirstThreeInput]> = [
      [
        'cover_grid_safe',
        (i) => ({ ...i, coverBoxes: [{ label: 'hook text', y: 700, height: 200 }] }),
      ],
      [
        'motion_first_scene',
        (i) => ({
          ...i,
          scenes: i.scenes.map((s, n) => (n === 0 ? { ...s, hasMotion: true } : s)),
        }),
      ],
      [
        'pattern_interrupt_by_3s',
        (i) => ({ ...i, patternInterruptAtSec: 2.4 }),
      ],
      [
        'triple_stake_visual',
        (i) => ({
          ...i,
          scene1: {
            ...i.scene1,
            visualDescription: 'hands flipping a passbook, cash beside the idle balance',
          },
        }),
      ],
      [
        'triple_stake_spoken',
        (i) => ({
          ...i,
          scene1: { ...i.scene1, voiceoverLine: 'I kept forty thousand rupees idle' },
        }),
      ],
      [
        'triple_stake_on_screen+sound_off',
        (i) => ({
          ...i,
          scene1: { ...i.scene1, onScreenCaption: '₹40,000 idle, zero earned' },
          // Batch 17: sound-off needs real supplied caption geometry.
          captionBox: { x: 140, y: 1100, width: 700, height: 120 },
        }),
      ],
    ];

    const base = auditFirstThreeSeconds(BAD_OPENING).proxyScore;
    // Each single fix from the bad base never lowers the score.
    for (const [name, fix] of fixes) {
      const after = auditFirstThreeSeconds(fix(BAD_OPENING)).proxyScore;
      assert.ok(after >= base, `${name}: ${base} -> ${after}`);
    }
    // Cumulative fixes are non-decreasing and reach the ceiling.
    let current = BAD_OPENING;
    let previous = base;
    for (const [name, fix] of fixes) {
      current = fix(current);
      const score = auditFirstThreeSeconds(current).proxyScore;
      assert.ok(score >= previous, `${name}: ${previous} -> ${score}`);
      previous = score;
    }
    assert.equal(previous, 10);
  });
});
