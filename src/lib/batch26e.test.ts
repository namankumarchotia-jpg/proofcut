/**
 * Batch 26E — panel fixtures incorporate script/modes/wiring signals
 * (dry proxy v4). Penalty-only by construction: v4 <= v3 on every
 * dimension of every cell; absent signals fail closed; fixtures
 * claim no live measurement. Movement v3->v4 is recalibration
 * (B21-B25 machinery now read), not reel change.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AVERAGE_PANEL_CELLS,
  CALIBRATION_ANCHORS_B26,
  DRY_SCORING_VERSION,
  DRY_SCORING_VERSION_V3,
  PANEL_DIMENSIONS,
  collectDryAuditInputs,
  formatDryPanelReport,
  runDryPanel,
  scoreDryFromAudits,
  scoreDryFromAuditsV3,
} from './averagePanel';
import { panelNicheStakeRead } from './nicheGenerality';
import { sampleFixtureFromRun } from './panelFixtureSampler';
import { scoreSampledFixture } from './sampledPanelScoring';
import type { ReelRun } from '../types/studio';

describe('batch26e proxy v4 version + determinism', () => {
  it('is deterministic, versioned v4, v3 kept side-by-side', () => {
    const first = runDryPanel();
    assert.deepEqual(first, runDryPanel());
    assert.equal(DRY_SCORING_VERSION, 'dry-proxy-v4-2026-12-14-batch26');
    assert.equal(DRY_SCORING_VERSION_V3, 'dry-proxy-v3-2026-12-14-batch20');
    assert.equal(first.dryScoringVersion, DRY_SCORING_VERSION);
    const text = formatDryPanelReport(first);
    assert.match(text, /Batch-26 proxy v4 vs v3 \(dry-proxy-v3-2026-12-14-batch20\)/);
    assert.match(text, /Penalty-only wiring of B21-B25 machinery/);
    assert.match(text, /Fixtures claim no live measurement/);
    assert.match(text, /No live score is claimed here/);
  });

  it('collect populates every v4 signal on all 8 cells', () => {
    for (const cell of AVERAGE_PANEL_CELLS) {
      const a = collectDryAuditInputs(cell);
      assert.ok(a.scriptPayoffVerdict, cell.id);
      assert.ok(a.scriptCoherenceVisualFlaggedShare !== undefined, cell.id);
      assert.ok(a.figureVerdict, cell.id);
      assert.ok(a.figureUntracedCount !== undefined, cell.id);
      assert.equal(a.captionGrammarConfidence, 'explicit', cell.id);
      // Fixtures carry no rendered audio/frame evidence: unmeasured.
      assert.equal(a.audioHookVerdict, 'unmeasured', cell.id);
      assert.equal(a.firstFrameVerdict, 'unmeasured', cell.id);
      assert.equal(a.firstFrameHookTextStatus, 'pass', cell.id);
      assert.equal(a.approvalMeasuredCount, 4, cell.id);
      assert.equal(a.approvalTotalCount, 6, cell.id);
      assert.equal(a.modeEntryPresent, false, cell.id);
      assert.match(a.modeAvailabilityDisclosure ?? '', /delta 0/, cell.id);
      assert.ok(a.nicheResolvedId, cell.id);
    }
  });
});

describe('batch26e penalty-only proof', () => {
  it('v4 <= v3 (and <= v2) every dimension, adjustments never positive', () => {
    const report = runDryPanel();
    for (const cell of report.cells) {
      for (const dim of PANEL_DIMENSIONS) {
        const v4 = cell.score.dimensions[dim];
        const v3 = cell.score.v3Dimensions![dim];
        const v2 = cell.score.v2Dimensions![dim];
        if (v4 !== null && v3 !== null) {
          assert.ok(v4 <= v3, `${cell.cellId} ${dim}: v4 ${v4} > v3 ${v3}`);
        }
        if (v4 !== null && v2 !== null) {
          assert.ok(v4 <= v2, `${cell.cellId} ${dim}: v4 ${v4} > v2 ${v2}`);
        }
      }
      assert.ok(cell.score.overall! <= cell.score.v3Overall!, cell.cellId);
      for (const adj of cell.score.v4Adjustments ?? []) {
        assert.ok(adj.delta <= 0, `${cell.cellId} ${adj.signal} +${adj.delta}`);
      }
    }
    // Headline vs the recorded v3 baseline (4.8 / 4.1 / 4.3).
    // 21 Dec caption figure value-normalisation: batch35 digit-only mismatch false-positived digit captions vs spelled-out voice figures of the same value (e.g. ₹40,000/forty thousand, 22 of 30/twenty two of thirty); true corruption still flags (two != 22). SoundOff-driven recalibration, not reel change; hook/originality unchanged weakest.
    assert.equal(report.stats.average, 4.6);
    assert.equal(report.coreExcludingNightAverage, 3.9);
    assert.equal(report.stats.worstQuartile.average, 4.1);
    assert.ok(report.stats.average! <= 4.8);
  });

  it('finance anchor: overall and every dimension at/below live (n=1)', () => {
    const finance = runDryPanel().cells[0];
    assert.equal(finance.cellId, 'finance-verdict');
    assert.equal(finance.score.overall, 5.4); // 21 Dec: digit caption figures now match spelled-out voice figures by value (batch35 false positives removed); every dimension still <= live anchor below
    assert.ok(finance.score.overall! <= CALIBRATION_ANCHORS_B26.financeLiveOverall);
    for (const dim of PANEL_DIMENSIONS) {
      assert.ok(
        finance.score.dimensions[dim]! <=
          CALIBRATION_ANCHORS_B26.financeLiveDimensions[dim],
        `finance ${dim} ${finance.score.dimensions[dim]} > live ${CALIBRATION_ANCHORS_B26.financeLiveDimensions[dim]}`
      );
    }
  });

  it('passing B21-B25 machinery earns no bonus (all-green v4 == v3)', () => {
    const base = collectDryAuditInputs(AVERAGE_PANEL_CELLS[0]);
    const green = scoreDryFromAudits({
      ...base,
      scriptPayoffVerdict: 'paid',
      scriptCoherenceVisualFlaggedShare: 0,
      figureUntracedCount: 0,
      figureWeakCount: 0,
      captionGrammarConfidence: 'explicit',
      audioHookVerdict: 'pass',
      firstFrameHookTextStatus: 'pass',
      nicheResolvedId: 'finance',
    });
    const v3 = scoreDryFromAuditsV3(base);
    assert.deepEqual(green.dimensions, v3.dimensions);
    assert.equal(green.overall, v3.overall);
  });

  it('absent v4 signals fail closed, never pass silently', () => {
    const base = collectDryAuditInputs(AVERAGE_PANEL_CELLS[0]);
    const {
      scriptPayoffVerdict: _p,
      scriptCoherenceVisualFlaggedShare: _c,
      figureUntracedCount: _f,
      captionGrammarConfidence: _g,
      audioHookVerdict: _a,
      firstFrameHookTextStatus: _ff,
      nicheResolvedId: _n,
      ...stripped
    } = base;
    const unmeasured = scoreDryFromAudits(stripped);
    const measured = scoreDryFromAudits(base);
    assert.ok(unmeasured.dimensions.hook! < measured.dimensions.hook!);
    assert.ok(unmeasured.dimensions.soundOff! < measured.dimensions.soundOff!);
    assert.match(unmeasured.evidence.hook, /unmeasured — fail-closed/);
    assert.match(unmeasured.evidence.originality, /unmeasured — fail-closed/);
  });
});

describe('batch26e observed drivers', () => {
  it('script gate blocks 8/8; payoff unpaid 3, partial 3, paid 2', () => {
    const report = runDryPanel();
    assert.equal(
      report.cells.filter((c) => c.auditInputs.scriptGateAgencyPassed === false).length,
      8
    );
    const byPayoff = (v: string) =>
      report.cells.filter((c) => c.auditInputs.scriptPayoffVerdict === v).map((c) => c.cellId);
    assert.deepEqual(byPayoff('unpaid'), ['fitness-list', 'food', 'education']);
    assert.deepEqual(byPayoff('partial'), ['finance-verdict', 'tech-demo', 'business']);
    assert.deepEqual(byPayoff('paid'), ['comedy', 'travel']);
  });

  it('figure provenance: block 4, warn 1, pass 3; point count declared only where format states it', () => {
    const report = runDryPanel();
    const byVerdict = (v: string) =>
      report.cells.filter((c) => c.auditInputs.figureVerdict === v).map((c) => c.cellId);
    assert.deepEqual(byVerdict('block'), ['finance-verdict', 'fitness-list', 'comedy', 'business']);
    assert.deepEqual(byVerdict('warn'), ['travel']);
    assert.deepEqual(byVerdict('pass'), ['food', 'tech-demo', 'education']);
    const finance = report.cells[0].auditInputs;
    assert.equal(finance.figurePointCountDeclared, 5); // verdict_5 format
    assert.equal(finance.figureStructuralCount, 2); // hook + caption "5"
    const fitness = report.cells[1].auditInputs;
    assert.equal(fitness.figurePointCountDeclared, 5); // "5 points" format
    assert.equal(fitness.figureUntracedCount, 2); // hook promises 3, not 5
    const food = report.cells[2].auditInputs;
    assert.equal(food.figurePointCountDeclared, null); // never inferred
  });

  it('breaking a v4 signal moves the score down, fixing it never above v3', () => {
    const base = collectDryAuditInputs(AVERAGE_PANEL_CELLS[2]); // food, figures pass
    const clean = scoreDryFromAudits(base);
    const brokenFigures = scoreDryFromAudits({ ...base, figureUntracedCount: 2, figureVerdict: 'block' });
    assert.ok(brokenFigures.dimensions.originality! < clean.dimensions.originality!);
    const brokenPayoff = scoreDryFromAudits({ ...base, scriptPayoffVerdict: 'unpaid' });
    const paidPayoff = scoreDryFromAudits({ ...base, scriptPayoffVerdict: 'paid' });
    assert.ok(brokenPayoff.dimensions.hook! < paidPayoff.dimensions.hook!);
    assert.ok(paidPayoff.dimensions.hook! <= paidPayoff.v3Dimensions!.hook!);
    const fallbackGrammar = scoreDryFromAudits({ ...base, captionGrammarConfidence: 'default_fallback' });
    assert.ok(fallbackGrammar.dimensions.soundOff! < clean.dimensions.soundOff!);
    const unresolvedNiche = scoreDryFromAudits({ ...base, nicheResolvedId: null });
    assert.ok(unresolvedNiche.dimensions.hook! < clean.dimensions.hook!);
  });
});

describe('batch26e niche read + sampled wiring', () => {
  it('panelNicheStakeRead resolves, and unresolved never borrows grammar', () => {
    const finance = panelNicheStakeRead({
      niche: 'personal finance',
      topic: 'Idle savings',
      buyerDetail: 'kept 40,000 rupees in a savings account and prices rose faster',
    });
    assert.equal(finance.nicheId, 'finance');
    assert.equal(finance.resolvedFrom, 'niche');
    const unknown = panelNicheStakeRead({
      niche: 'underwater basket weaving',
      topic: 'zzz qqq',
      buyerDetail: 'some detail',
    });
    assert.equal(unknown.nicheId, null);
    assert.equal(unknown.hasStake, null);
    assert.match(unknown.disclosure, /fail closed/);
  });

  it('sampler carries scriptAudit presence + declared point count, mode origin absent', () => {
    const run = {
      id: 'run-26e',
      createdAt: '2026-12-14T00:00:00.000Z',
      hook: '5 reasons your cash is dying',
      buyerDetail: 'kept 40,000 rupees for a year, earned 1,600',
      audioVoicePath: 'human_take',
      approvalStatus: 'pending_approval',
      decision: 'pending',
      musicTrack: undefined,
      rapidList: { config: { pointCount: 5 } },
      scenes: AVERAGE_PANEL_CELLS[0].currentTypical.scenes.map((s, i) => ({
        sceneNumber: i + 1,
        durationSec: s.durationSec,
        visualSourceType: 'licensed_stock',
        visualDescription: s.visualDescription,
        onScreenCaption: s.onScreenCaption,
        voiceoverLine: s.voiceoverLine,
        soundCue: s.soundCue,
        safeZoneNote: '',
        fallbackRung: 'candidate',
      })),
    } as unknown as ReelRun;
    const result = sampleFixtureFromRun(run, {
      cellId: 'finance-verdict',
      niche: 'personal finance',
      format: 'verdict_5 rapid list (tight_words)',
      topic: 'Idle savings losing to inflation',
    });
    assert.ok('fixture' in result);
    if (!('fixture' in result)) return;
    assert.equal(result.fixture.scriptAuditRecorded, false);
    assert.equal(result.fixture.scriptAuditBlockedCount, null);
    assert.equal(result.fixture.declaredPointCount, 5);
    assert.ok(
      result.fixture.provenance.missingSignals.some((s) => /scriptAudit record/.test(s))
    );
    assert.ok(
      result.fixture.provenance.missingSignals.some((s) => /mode origin/.test(s))
    );
    const scored = scoreSampledFixture(result.fixture);
    // Declared point count from the run config reaches figure provenance.
    assert.equal(scored.auditInputs?.figurePointCountDeclared, 5);
    assert.match(scored.auditInputs?.figurePointCountSource ?? '', /declared on fixture\/run/);
    // Sampled v4 adjustments are penalty-only too.
    for (const adj of scored.score.v4Adjustments ?? []) {
      assert.ok(adj.delta <= 0, `${adj.signal} +${adj.delta}`);
    }
    assert.ok(scored.missingSignals.some((s) => /mode origin/.test(s)));
  });
});
