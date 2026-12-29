/**
 * Batch 16A — panel proxy blindness + stake-hook generation.
 * Local, dry, no provider calls. Judge/gates unchanged, auto-publish
 * OFF, licence honesty, n=1 labelling.
 *
 * Scope 1: dry panel wires hook binding (B15 audit, 0/8), stance
 * density, voice proxy (penalty-only TTS), caption gate, sourcing
 * rung states — calibrated, no inflation (finance dry <= 6.2 live;
 * generic hooks earn no binding credit).
 * Scope 2: deterministic stake-hook candidates bind scene 1 without
 * hook-card fallback across 8 niches, verified against the real
 * B15 auditHookScene1Binding; vague/no detail = honest non-binding.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AVERAGE_PANEL_CELLS,
  CALIBRATION_ANCHORS_B16,
  DRY_SCORING_VERSION,
  collectDryAuditInputs,
  formatDryPanelReport,
  runDryPanel,
  scoreDryFromAudits,
} from './averagePanel';
import {
  ensureSpecificStakeHookCandidates,
  generateStakeHookCandidates,
  isSpecificStakeCandidate,
  runHookTournament,
} from './hookTournament';
import { auditHookScene1Binding } from './failureFloor';

describe('batch16a panel proxy wiring', () => {
  it('all 8 cells read binding/stance/voice-proxy/caption-gate/sourcing', () => {
    const report = runDryPanel();
    assert.equal(report.dryScoringVersion, DRY_SCORING_VERSION);
    for (const cell of report.cells) {
      const a = cell.auditInputs;
      // B15 evidence: 0/8 current-typical cells bind.
      assert.equal(a.hookBindingBound, false, cell.cellId);
      assert.equal(a.hookBindingChannelsBound, 0, cell.cellId);
      assert.equal(a.hookBindingFallback, 'hook_card', cell.cellId);
      assert.ok(a.stanceDensityDisclosure.length > 20, cell.cellId);
      assert.equal(a.stanceDensityFloorMet, false, cell.cellId);
      assert.equal(a.sourcingRungStates.length, a.sceneCount, cell.cellId);
      assert.ok(
        a.sourcingRungStates.every((r) => /scene \d+:/.test(r)),
        cell.cellId
      );
      if (cell.voiceMode === 'tts') {
        assert.ok(a.voiceProxyScore !== null, cell.cellId);
        assert.match(a.voiceProxyDisclosure, /not a judge score/i);
      } else {
        // Human takes are never scored by a TTS direction proxy.
        assert.equal(a.voiceProxyScore, null, cell.cellId);
      }
    }
    const text = formatDryPanelReport(report);
    assert.match(text, /Batch-16 wired signals/);
    assert.match(text, /hook scene-1 binding: 0\/8 cells bound/);
    assert.match(text, /recalibration, not reel change/);
  });

  it('calibration: finance dry stays at/below 6.2 live, no cell inflates vs B15', () => {
    const report = runDryPanel();
    const finance = report.cells[0];
    assert.ok(
      finance.score.overall! <= CALIBRATION_ANCHORS_B16.financeDryOverallMax,
      `finance dry ${finance.score.overall} must stay <= 6.2 live (n=1)`
    );
    // B15 dry before recalibration (IMPLEMENTATION_RAPID_LIST.md):
    // avg 5.0, core 4.4, worst quartile 4.6, finance 5.6.
    assert.ok(report.stats.average! <= 5.0, `avg ${report.stats.average}`);
    assert.ok(report.coreExcludingNightAverage! <= 4.4);
    assert.ok(report.stats.worstQuartile.average! <= 4.6);
    assert.ok(finance.score.overall! <= 5.6);
    const b15Overall: Record<string, number> = {
      'finance-verdict': 5.6,
      'fitness-list': 5.0,
      food: 5.3,
      'tech-demo': 4.7,
      education: 4.8,
      comedy: 4.4,
      business: 5.0,
      travel: 5.0,
    };
    for (const cell of report.cells) {
      assert.ok(
        cell.score.overall! <= b15Overall[cell.cellId],
        `${cell.cellId} inflated: ${cell.score.overall} > B15 ${b15Overall[cell.cellId]}`
      );
      // Generic hooks earn no binding credit and are capped.
      assert.ok(
        cell.score.dimensions.hook! <= CALIBRATION_ANCHORS_B16.unboundHookCap,
        `${cell.cellId} hook ${cell.score.dimensions.hook} over unbound cap`
      );
    }
  });

  it('binding credit only when channels bind; partial binding capped lower', () => {
    const finance = AVERAGE_PANEL_CELLS[0];
    const base = collectDryAuditInputs(finance);
    const unbound = scoreDryFromAudits(base);
    const bound = scoreDryFromAudits({
      ...base,
      hookBindingBound: true,
      hookBindingChannelsBound: 3,
      hookBindingUnbound: [],
      hookBindingFallback: 'none_needed',
      firstSecondChannelsPassed: 3,
      hookStakeNorm: 1,
    });
    assert.ok(bound.dimensions.hook! > unbound.dimensions.hook!);
    const partial = scoreDryFromAudits({
      ...base,
      firstSecondChannelsPassed: 3,
      hookStakeNorm: 1,
      hookBindingChannelsBound: 1,
      hookBindingUnbound: ['caption', 'visual'],
    });
    assert.ok(
      partial.dimensions.hook! <= CALIBRATION_ANCHORS_B16.partiallyBoundHookCap
    );
    assert.match(unbound.evidence.hook, /no binding credit/);
  });

  it('voice proxy is penalty-only and TTS-only; stance density cannot inflate', () => {
    const ttsCell = AVERAGE_PANEL_CELLS.find(
      (c) => c.currentTypical.voiceMode === 'tts'
    )!;
    const base = collectDryAuditInputs(ttsCell);
    const perfectProxy = scoreDryFromAudits({ ...base, voiceProxyScore: 100 });
    const poorProxy = scoreDryFromAudits({ ...base, voiceProxyScore: 40 });
    assert.ok(poorProxy.dimensions.voice! < perfectProxy.dimensions.voice!);
    // Perfect proxy earns no bonus over the same inputs with the
    // proxy absent: penalty-only by construction.
    const human = scoreDryFromAudits({
      ...base,
      voiceMode: 'human_take',
      voiceProxyScore: 40,
    });
    const humanNoProxy = scoreDryFromAudits({
      ...base,
      voiceMode: 'human_take',
      voiceProxyScore: null,
    });
    assert.equal(human.dimensions.voice, humanNoProxy.dimensions.voice);
    // Stance: density below the old share pulls voice down; density
    // above it cannot push voice past the old share (min cap).
    const densityLow = scoreDryFromAudits({
      ...base,
      stanceVerdictShare: 0.8,
      stanceDensityVerdictRatio: 0,
      stanceDensityStrongRatio: 0,
    });
    const densityHigh = scoreDryFromAudits({
      ...base,
      stanceVerdictShare: 0.8,
      stanceDensityVerdictRatio: 1,
      stanceDensityStrongRatio: 0,
    });
    const shareOnly = scoreDryFromAudits({
      ...base,
      stanceVerdictShare: 0.8,
      stanceDensityVerdictRatio: 0.8,
      stanceDensityStrongRatio: 0,
    });
    assert.ok(densityLow.dimensions.voice! < shareOnly.dimensions.voice!);
    assert.equal(densityHigh.dimensions.voice, shareOnly.dimensions.voice);
  });

  it('caption gate sees object labels; sourcing penalties only subtract', () => {
    const finance = collectDryAuditInputs(AVERAGE_PANEL_CELLS[0]);
    // Batch29 captionGrammar Unicode/signed-figure fix: finance
    // captions now align honestly, object_label no longer fires;
    // abstract_filler remains flagged (non-blocking).
    assert.ok(
      finance.captionGateFlagCodes.includes('abstract_filler'),
      `finance caption gate codes: ${finance.captionGateFlagCodes.join(',')}`
    );
    assert.ok(finance.captionFlagCount >= 1);
    assert.ok(finance.sourcingLicenceUnknownShare > 0);
    assert.ok(
      finance.sourcingRungStates.some((r) => /licence unknown, disclosed/.test(r))
    );
    const clean = scoreDryFromAudits({
      ...finance,
      captionFlagCount: 0,
      captionGateBlockingCount: 0,
      captionGateFlagCodes: [],
      sourcingLicenceUnknownShare: 0,
      sourcingPlaceholderShare: 0,
      sourcingPremisePartialShare: 0,
    });
    const gated = scoreDryFromAudits(finance);
    assert.ok(clean.dimensions.soundOff! > gated.dimensions.soundOff!);
    assert.ok(clean.dimensions.originality! > gated.dimensions.originality!);
    // Comedy meme licence-unknown and tech placeholder are disclosed.
    const comedy = collectDryAuditInputs(
      AVERAGE_PANEL_CELLS.find((c) => c.id === 'comedy')!
    );
    assert.ok(comedy.sourcingLicenceUnknownShare > 0.3);
    const tech = collectDryAuditInputs(
      AVERAGE_PANEL_CELLS.find((c) => c.id === 'tech-demo')!
    );
    assert.ok(tech.sourcingPlaceholderShare > 0);
    assert.ok(tech.sourcingRungStates.some((r) => /placeholder/.test(r)));
  });
});

const NICHE_FIXTURES: Array<[string, string]> = [
  [
    'finance',
    'kept 40,000 rupees in a savings account for a year and earned 1,600 rupees interest',
  ],
  [
    'fitness',
    'coach filmed 30 beginner squats in one week and 22 had knees caving in',
  ],
  ['food', 'dosa batter sat 14 hours in a cold kitchen and barely rose'],
  [
    'tech',
    'spreadsheet cleanup used to take 2 hours by hand, now the dedupe finishes in 40 seconds',
  ],
  [
    'education',
    'students think doubling money takes 10 years, actually it means about 7 years',
  ],
  [
    'comedy',
    'my landlord pretended the rent message in our whatsapp group was a joke',
  ],
  [
    'business',
    'cafe discount week cut weekly profit from 18,000 to 11,500 rupees',
  ],
  [
    'travel',
    'two days in Kasol cost 3,400 rupees total including a 600 rupees dorm bed',
  ],
];

describe('batch16a stake-hook generation', () => {
  it('8 niches bind scene 1 without card fallback (real B15 audit)', () => {
    for (const [niche, detail] of NICHE_FIXTURES) {
      const result = generateStakeHookCandidates({
        niche,
        buyerDetail: detail,
      });
      assert.equal(result.binding, 'bound', `${niche}: ${result.disclosure}`);
      assert.ok(result.candidates.length >= 1, niche);
      assert.match(result.disclosure, /without hook-card fallback/);
      assert.match(result.disclosure, /no licence is claimed/);
      for (const candidate of result.candidates) {
        assert.ok(candidate.text.length <= 28, `${niche}: ${candidate.text}`);
        assert.ok(
          !/\d/.test(candidate.firstSpokenLine),
          `${niche}: spoken digits in "${candidate.firstSpokenLine}"`
        );
        // Every title figure is verbatim in the buyer detail.
        for (const token of candidate.text.match(/\d[\d,]*/g) ?? []) {
          assert.ok(
            detail.replace(/,/g, '').includes(token.replace(/,/g, '')),
            `${niche}: invented figure ${token} in "${candidate.text}"`
          );
        }
        assert.equal(candidate.premiseClip, undefined, niche);
        const binding = auditHookScene1Binding({
          hook: candidate.text,
          niche,
          buyerDetail: detail,
          scene1: {
            voiceoverLine: candidate.firstSpokenLine,
            onScreenCaption: candidate.firstCaption ?? candidate.text,
            visualDescription: candidate.firstVisualDescription,
            visualKind: 'stock',
          },
        });
        assert.equal(
          binding.bound,
          true,
          `${niche} "${candidate.text}": ${JSON.stringify(binding.channels)}`
        );
        assert.equal(binding.fallback.kind, 'none_needed', niche);
      }
    }
  });

  it('vague or absent detail is honest non-binding, nothing invented', () => {
    const vague: Array<[string, string]> = [
      ['finance', 'money tips for everyone'],
      ['fitness', 'get fit fast'],
      ['food', 'tasty recipe'],
      ['tech', 'great app'],
      ['education', 'study tips'],
      ['comedy', 'funny jokes'],
      ['business', 'grow your business'],
      ['travel', 'beautiful places'],
    ];
    for (const [niche, detail] of vague) {
      const result = generateStakeHookCandidates({ niche, buyerDetail: detail });
      assert.equal(result.binding, 'non_binding', niche);
      assert.equal(result.candidates.length, 0, niche);
      assert.match(result.disclosure, /non-binding/);
      assert.match(result.disclosure, /never invent|nothing was invented|no .* was invented/i);
    }
    const absent = generateStakeHookCandidates({ niche: 'finance' });
    assert.equal(absent.binding, 'non_binding');
    assert.equal(absent.candidates.length, 0);
    const unknownNiche = generateStakeHookCandidates({
      niche: 'astrology',
      buyerDetail: 'kept 40,000 rupees in a savings account',
    });
    assert.equal(unknownNiche.binding, 'non_binding');
    assert.equal(unknownNiche.niche, null);
  });

  it('generic hooks rejected; numbered promise dropped when generic (20 Dec)', () => {
    const numbered = generateStakeHookCandidates({
      niche: 'finance',
      buyerDetail: NICHE_FIXTURES[0][1],
      pointCount: 5,
    });
    assert.equal(numbered.binding, 'bound');
    for (const c of numbered.candidates) {
      // 20 Dec gate: numbered+stake alone is generic-eliminated, so
      // generation ships the non-numbered specific stake title and
      // discloses the dropped numbered promise.
      assert.doesNotMatch(c.text, /^5 reasons /);
      assert.ok(c.text.length <= 28);
      assert.ok(isSpecificStakeCandidate(c), c.text);
    }
    assert.match(numbered.disclosure, /numbered promise dropped/);
    assert.ok(
      numbered.rejected.some((r) => /generic numbered form/.test(r.reason))
    );
    // A point count that cannot fit with the stake refuses rather
    // than shipping a generic or off-format hook.
    const impossible = generateStakeHookCandidates({
      niche: 'comedy',
      buyerDetail: NICHE_FIXTURES[5][1],
      pointCount: 5,
    });
    if (impossible.binding === 'bound') {
      for (const c of impossible.candidates) {
        assert.doesNotMatch(c.text, /^5 reasons /);
      }
    } else {
      assert.equal(impossible.candidates.length, 0);
      assert.match(impossible.disclosure, /non-binding/);
    }
  });

  it('tournament field repair injects bound niche candidates', () => {
    const generic = [
      {
        id: 'g1',
        text: '3 squat mistakes',
        family: 'number',
        firstSpokenLine: 'Three squat mistakes killing progress.',
        firstVisualDescription: 'stock gym wide shot',
      },
    ];
    const repaired = ensureSpecificStakeHookCandidates(generic, {
      buyerDetail: NICHE_FIXTURES[1][1],
      niche: 'fitness',
    });
    assert.ok(repaired.injected.length >= 1);
    assert.match(repaired.note, /bind scene 1 without hook-card fallback/);
    const tournament = runHookTournament(repaired.candidates);
    assert.ok(tournament.winner.candidate.text.length <= 28);
    // Without a niche, batch-10 behaviour is unchanged (no crash).
    const legacy = ensureSpecificStakeHookCandidates(generic, {
      buyerDetail: NICHE_FIXTURES[0][1],
    });
    assert.ok(legacy.candidates.length >= generic.length);
  });

  it('assembly guards: cost/label not glued across clauses', () => {
    // Panel business detail: profit figures must not attach to orders.
    const business = generateStakeHookCandidates({
      niche: 'business',
      buyerDetail:
        'a 20 percent discount week lifted orders 9 percent but cut weekly profit from 18,000 to 11,500 rupees',
    });
    for (const c of business.candidates) {
      assert.ok(!/^orders 18,000/.test(c.text), c.text);
      assert.ok(!/rs 9/i.test(c.text), c.text);
    }
    // Panel finance detail: "prices rose" must not become "40,000 rose".
    const finance = generateStakeHookCandidates({
      niche: 'finance',
      buyerDetail:
        'kept 40,000 rupees in a savings account for a year and earned 1,600 rupees interest while prices rose faster',
    });
    for (const c of finance.candidates) {
      assert.ok(!/40,000 rose/.test(c.text), c.text);
    }
  });
});
