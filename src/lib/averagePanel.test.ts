import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AVERAGE_PANEL_CELLS,
  DRY_PROXY_LABEL,
  LIVE_PANEL_SPEC,
  PANEL_DIMENSIONS,
  PANEL_TARGET,
  collectDryAuditInputs,
  formatDryPanelReport,
  mean,
  runDryPanel,
  scoreDryFromAudits,
  summarisePanelScores,
  validateLivePanelSpec,
  validatePanelCells,
  worstQuartileAverage,
  type DimensionScores,
  type DryAuditInputs,
} from './averagePanel';

const dims = (value: number): DimensionScores => ({
  hook: value,
  voice: value,
  originality: value,
  sound: value,
  soundOff: value,
  night: value,
});

function auditInputs(overrides: Partial<DryAuditInputs>): DryAuditInputs {
  return {
    firstSecondChannelsPassed: 0,
    firstSecondFailing: ['spoken', 'onScreen', 'visual'],
    fourMistakePassed: 4,
    hookStackIssueCount: 2,
    hookStakeNorm: 0,
    originalityLintScore: 6.6,
    stanceVerdictShare: 0.33,
    buyerDetailUsed: true,
    captionSharpShare: 0.83,
    captionCoverage: 1,
    captionFlagCount: 1,
    captionReadabilityIssueCount: 0,
    titleAtZero: true,
    fundamentalsSound: 5,
    fundamentalsCaptions: 10,
    hasBgm: false,
    sfxPlanned: true,
    voiceMode: 'human_take',
    avgWordsPerLine: 7.7,
    creatorShare: 0,
    proofCardShare: 1 / 6,
    premiseVerifiedShare: 0,
    stockShare: 0.5,
    brightShare: 1 / 6,
    sceneCount: 6,
    openLoopIssueCount: 0,
    // Batch 16A wired signals: default mirrors the finance fixture
    // (unbound generic hook, stance floor missed, human take).
    hookBindingBound: false,
    hookBindingChannelsBound: 0,
    hookBindingUnbound: ['spoken', 'caption', 'visual'],
    hookBindingFallback: 'hook_card',
    stanceDensityVerdictRatio: 0.4,
    stanceDensityStrongRatio: 0.2,
    stanceDensityFloorMet: false,
    stanceDensityDisclosure: 'test fixture',
    voiceProxyScore: null,
    voiceProxyIssueCount: 0,
    voiceProxyDisclosure: 'Human take: not scored.',
    captionGateBlockingCount: 1,
    captionGateFlagCodes: ['object_label_caption'],
    sourcingRungStates: ['scene 1: premise_youtube partial (licence unknown, disclosed)'],
    sourcingLicenceUnknownShare: 1 / 6,
    sourcingPlaceholderShare: 0,
    sourcingPremisePartialShare: 1 / 6,
    ...overrides,
  };
}

describe('average panel fixtures', () => {
  it('has the 8 fixed cells, complete and labelled test-supplied', () => {
    assert.deepEqual(validatePanelCells(), []);
    assert.deepEqual(
      AVERAGE_PANEL_CELLS.map((cell) => cell.id),
      [
        'finance-verdict',
        'fitness-list',
        'food',
        'tech-demo',
        'education',
        'comedy',
        'business',
        'travel',
      ]
    );
    for (const cell of AVERAGE_PANEL_CELLS) {
      assert.match(cell.buyerDetailFixture, /TEST-SUPPLIED/);
      assert.match(cell.buyerDetailProvenance, /not a real buyer/);
      for (const dim of PANEL_DIMENSIONS) {
        assert.ok(cell.expectedDimensions[dim].length > 20, `${cell.id} ${dim}`);
      }
      assert.ok(cell.currentTypical.weaknessBasis.length >= 2, cell.id);
    }
  });

  it('finance fixture mirrors the B11/B12 live weakness shape', () => {
    const finance = AVERAGE_PANEL_CELLS[0];
    const inputs = collectDryAuditInputs(finance);
    assert.equal(inputs.creatorShare, 0);
    assert.equal(inputs.hasBgm, false);
    assert.equal(inputs.voiceMode, 'human_take');
    assert.ok(inputs.proofCardShare > 0);
    // Generic numbered hook: no triple-stake channel passes, as live hook 3.
    assert.equal(inputs.firstSecondChannelsPassed, 0);
    assert.equal(inputs.hookStakeNorm, 0);
  });

  it('no cell fixture claims creator material it does not have', () => {
    for (const cell of AVERAGE_PANEL_CELLS) {
      assert.equal(collectDryAuditInputs(cell).creatorShare, 0, cell.id);
    }
  });
});

describe('panel math', () => {
  it('mean handles empty and rounds to one decimal', () => {
    assert.equal(mean([]), null);
    assert.equal(mean([6.2]), 6.2);
    assert.equal(mean([4, 5, 6]), 5);
    assert.equal(mean([4.4, 4.7]), 4.6);
  });

  it('worst quartile is ceil(n/4) lowest (8 cells -> worst 2)', () => {
    assert.deepEqual(worstQuartileAverage([]), { count: 0, average: null });
    assert.deepEqual(worstQuartileAverage([9]), { count: 1, average: 9 });
    assert.deepEqual(worstQuartileAverage([8, 4, 6, 5, 7, 9, 3, 6]), {
      count: 2,
      average: 3.5,
    });
    assert.equal(worstQuartileAverage([5, 4, 6, 7, 8]).count, 2);
  });

  it('summarise ranks weakest links and cells, excludes incomplete', () => {
    const stats = summarisePanelScores([
      { cellId: 'a', overall: 4, dimensions: { ...dims(4), hook: 2 } },
      { cellId: 'b', overall: 6, dimensions: { ...dims(6), hook: 3 } },
      { cellId: 'c', overall: 8, dimensions: dims(8) },
      { cellId: 'd', overall: 5, dimensions: dims(5) },
      { cellId: 'e', overall: null, dimensions: { ...dims(7), sound: null } },
    ]);
    assert.equal(stats.completeCells, 4);
    assert.deepEqual(stats.incompleteCellIds, ['e']);
    assert.equal(stats.average, 5.8);
    assert.deepEqual(stats.worstQuartile, {
      count: 1,
      cellIds: ['a'],
      average: 4,
    });
    assert.equal(stats.weakestLinks[0].dimension, 'hook');
    assert.deepEqual(stats.weakestLinks[0].cellsUnder5, ['a', 'b']);
    assert.equal(
      stats.weakestLinks[0].gapToTargetLow,
      Math.round((PANEL_TARGET.low - stats.weakestLinks[0].average!) * 10) / 10
    );
    assert.deepEqual(
      stats.cellsWeakestFirst.map((cell) => cell.cellId),
      ['a', 'd', 'b', 'c']
    );
    // Sound average is over measured cells only, never zero-filled.
    assert.equal(stats.perDimensionAverages.sound.measuredCells, 4);
  });

  it('all-incomplete panel reports null average, not zero', () => {
    const stats = summarisePanelScores([
      { cellId: 'a', overall: null, dimensions: dims(5) },
    ]);
    assert.equal(stats.average, null);
    assert.equal(stats.worstQuartile.average, null);
    assert.equal(stats.gapToTargetLow, null);
  });
});

describe('dry proxy scoring', () => {
  it('is deterministic and labelled dry, never live', () => {
    const first = runDryPanel();
    const second = runDryPanel();
    assert.deepEqual(first, second);
    assert.equal(first.kind, 'dry_proxy');
    assert.equal(first.isLive, false);
    assert.equal(first.label, DRY_PROXY_LABEL);
    assert.match(first.label, /NOT a live critique/);
    const report = formatDryPanelReport(first);
    assert.match(report, /DRY PROXY/);
    assert.match(report, /NOT a live critique/);
    assert.match(report, /No live score is claimed here/);
    assert.match(report, /test-supplied/);
  });

  it('finance dry shape sits near the B11/B12 live shape, below it', () => {
    const finance = runDryPanel().cells[0];
    // Live B11/B12: hook 3, voice 7, originality 4, sound 6,
    // sound-off 8, night 9, overall 6.2. Proxy must not flatter it.
    assert.ok(finance.score.dimensions.hook! <= 3.5);
    assert.ok(finance.score.dimensions.originality! <= 4);
    assert.ok(finance.score.dimensions.sound! <= 6);
    assert.ok(finance.score.overall! < 6.2);
    assert.ok(finance.score.coreExcludingNight! < finance.score.overall!);
  });

  it('panel average is honest about the gap to 8-9', () => {
    const report = runDryPanel();
    assert.equal(report.stats.completeCells, 8);
    assert.ok(report.stats.average! < PANEL_TARGET.low);
    assert.ok(report.stats.gapToTargetLow! > 0);
    assert.equal(report.stats.worstQuartile.count, 2);
    assert.ok(report.stats.worstQuartile.average! <= report.stats.average!);
    // Known ceilings are the weakest links: originality and hook.
    assert.deepEqual(
      report.stats.weakestLinks.slice(0, 2).map((link) => link.dimension),
      ['originality', 'hook']
    );
    assert.equal(report.stats.weakestLinks[0].cellsUnder5.length, 8);
  });

  it('creator material + stake channels lift hook and originality', () => {
    const weak = scoreDryFromAudits(auditInputs({}));
    const strong = scoreDryFromAudits(
      auditInputs({
        firstSecondChannelsPassed: 3,
        firstSecondFailing: [],
        hookStackIssueCount: 0,
        hookStakeNorm: 1,
        creatorShare: 0.5,
        stockShare: 0,
        hasBgm: true,
        fundamentalsSound: 8,
        // Batch 16A: a strong hook must also BIND scene 1; form alone
        // is capped at the generic-hook anchor.
        hookBindingBound: true,
        hookBindingChannelsBound: 3,
        hookBindingUnbound: [],
        hookBindingFallback: 'none_needed',
        stanceDensityVerdictRatio: 1,
        stanceDensityStrongRatio: 1,
        stanceDensityFloorMet: true,
        captionGateBlockingCount: 0,
        captionGateFlagCodes: [],
        sourcingLicenceUnknownShare: 0,
        sourcingPremisePartialShare: 0,
      })
    );
    assert.ok(strong.dimensions.hook! > weak.dimensions.hook! + 3);
    assert.ok(strong.dimensions.originality! > weak.dimensions.originality! + 1);
    assert.ok(strong.overall! > weak.overall!);
  });

  it('TTS voice is capped below what a human take can earn', () => {
    const tts = scoreDryFromAudits(
      auditInputs({ voiceMode: 'tts', stanceVerdictShare: 1 })
    );
    const human = scoreDryFromAudits(
      auditInputs({ voiceMode: 'human_take', stanceVerdictShare: 1 })
    );
    assert.ok(tts.dimensions.voice! <= 5.5);
    assert.ok(human.dimensions.voice! > tts.dimensions.voice!);
  });

  it('no BGM caps sound; unmeasured sound makes overall incomplete', () => {
    const noBgm = scoreDryFromAudits(
      auditInputs({ hasBgm: false, fundamentalsSound: 10 })
    );
    assert.ok(noBgm.dimensions.sound! <= 6.5);
    const unmeasured = scoreDryFromAudits(
      auditInputs({ fundamentalsSound: null })
    );
    assert.equal(unmeasured.dimensions.sound, null);
    assert.equal(unmeasured.overall, null);
    assert.equal(unmeasured.coreExcludingNight, null);
  });
});

describe('live panel spec', () => {
  it('rotation covers all 8 cells inside the shared quota day', () => {
    assert.deepEqual(validateLivePanelSpec(), []);
    assert.equal(LIVE_PANEL_SPEC.quotaPerCell.totalCalls, 8);
    assert.deepEqual(
      LIVE_PANEL_SPEC.quotaPerCell.breakdown.map((stage) => stage.stage),
      ['grounding', 'generation', 'tts', 'critique', 'stt', 'premiseVision', 'eyesVision', 'stockVision']
    );
    assert.equal(LIVE_PANEL_SPEC.quotaDay.sharedDailyCap, 20);
    assert.equal(LIVE_PANEL_SPEC.quotaDay.protectedReserve, 2);
    assert.equal(LIVE_PANEL_SPEC.quotaDay.cellsPerDay, 2);
    assert.equal(LIVE_PANEL_SPEC.quotaDay.panelDays, 4);
    assert.equal(LIVE_PANEL_SPEC.quotaDay.totalPanelCalls, 64);
  });

  it('comparability rules forbid pooling and proxy substitution', () => {
    const rules = LIVE_PANEL_SPEC.comparabilityRules.join('\n');
    assert.match(rules, /human take vs TTS/);
    assert.match(rules, /never replaced by its dry proxy/);
    assert.match(rules, /never scored zero/);
    assert.match(rules, /test-supplied/);
    assert.match(LIVE_PANEL_SPEC.label, /LIVE PANEL/);
    assert.ok(LIVE_PANEL_SPEC.reportingFormat.length >= 4);
  });
});
