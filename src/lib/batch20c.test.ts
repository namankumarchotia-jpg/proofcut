/**
 * Batch 20C — dry panel proxy v3 + problem hunt.
 * Local, dry, no provider calls. Judge/gates unchanged, auto-publish
 * OFF, licence honesty, n=1 labelling. NO score inflation: v3 wires
 * B14-B19 machinery as penalties / disclosed zeros on top of the
 * frozen v2 formula, so v3 <= v2 everywhere by construction.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AVERAGE_PANEL_CELLS,
  BATCH20_PROBLEM_HUNT,
  CALIBRATION_ANCHORS_B20,
  DRY_SCORING_VERSION,
  DRY_SCORING_VERSION_V2,
  PANEL_DIMENSIONS,
  collectDryAuditInputs,
  formatDryPanelReport,
  runDryPanel,
  scoreDryFromAudits,
  scoreDryFromAuditsV2,
} from './averagePanel';

describe('batch20c proxy v3 determinism + version', () => {
  it('is deterministic, versioned v3, v2 kept for comparison', () => {
    const first = runDryPanel();
    const second = runDryPanel();
    assert.deepEqual(first, second);
    assert.equal(DRY_SCORING_VERSION, 'dry-proxy-v4-2026-12-14-batch26'); // batch26E recalibration; v3 kept side-by-side
    assert.equal(first.dryScoringVersion, DRY_SCORING_VERSION);
    assert.equal(DRY_SCORING_VERSION_V2, 'dry-proxy-v2-2026-12-14-batch16');
    const text = formatDryPanelReport(first);
    assert.match(text, /dry-proxy-v4-2026-12-14-batch26/);
    assert.match(text, /Batch-26 proxy v4 vs v3 \(dry-proxy-v3-2026-12-14-batch20\)/);
    assert.match(text, /Batch-20 proxy v3 vs v2 \(dry-proxy-v2-2026-12-14-batch16\)/);
    assert.match(text, /No live score is claimed here/);
  });

  it('collect populates every v3 signal on all 8 cells', () => {
    for (const cell of AVERAGE_PANEL_CELLS) {
      const a = collectDryAuditInputs(cell);
      assert.ok(a.captionGrammarType, cell.id);
      assert.ok(a.captionGrammarBlockingShare !== undefined, cell.id);
      assert.ok(a.intakeStatus, cell.id);
      assert.ok(a.stakeHookGeneratorBinding, cell.id);
      assert.ok(a.firstThreeProxyScore !== undefined, cell.id);
      assert.match(a.geometrySource ?? '', /ass_layout/, cell.id);
      assert.ok((a.floorFailingGuarantees ?? []).length > 0, cell.id);
      assert.equal(a.soundDuckMeasured, false, cell.id);
      assert.equal(a.soundBpmMeasured, false, cell.id);
      assert.equal(a.quotaDryCallsSpent, 0, cell.id);
      assert.match(a.quotaDisclosure ?? '', /denial = disclosed no-call/, cell.id);
    }
  });

  it('observed machinery reads: grammar blocks 7/8, intake binds 4/8, geometry safe 8/8', () => {
    const report = runDryPanel();
    const grammarBlocking = report.cells.filter(
      (c) => (c.auditInputs.captionGrammarBlockingShare ?? 0) > 0
    );
    assert.equal(grammarBlocking.length, 7);
    const intakeReady = report.cells.filter((c) => c.auditInputs.intakeBindingReady);
    assert.deepEqual(
      intakeReady.map((c) => c.cellId),
      ['finance-verdict', 'fitness-list', 'tech-demo', 'business']
    );
    // Generator cross-check agrees with intake on every cell.
    for (const cell of report.cells) {
      assert.equal(
        cell.auditInputs.stakeHookGeneratorBinding === 'bound',
        cell.auditInputs.intakeBindingReady,
        cell.cellId
      );
      assert.equal(cell.auditInputs.geometryCoverSafe, true, cell.cellId);
      assert.equal(cell.auditInputs.geometryCaptionZoneViolationCount, 0, cell.cellId);
      // Floor honest unknowns: loudness + scene-1 stake fail everywhere.
      assert.ok(
        cell.auditInputs.floorFailingGuarantees!.includes('loudness_band'),
        cell.cellId
      );
      assert.ok(
        cell.auditInputs.floorFailingGuarantees!.includes(
          'scene1_stake_visual_or_hook_card'
        ),
        cell.cellId
      );
    }
  });
});

describe('batch20c calibration / no-inflation guard', () => {
  it('v3 <= v2 on every dimension of every cell; adjustments never positive', () => {
    const report = runDryPanel();
    for (const cell of report.cells) {
      for (const dim of PANEL_DIMENSIONS) {
        const v3 = cell.score.dimensions[dim];
        const v2 = cell.score.v2Dimensions![dim];
        if (v3 !== null && v2 !== null) {
          assert.ok(v3 <= v2, `${cell.cellId} ${dim}: v3 ${v3} > v2 ${v2}`);
        }
      }
      assert.ok(cell.score.overall! <= cell.score.v2Overall!, cell.cellId);
      for (const adj of cell.score.v3Adjustments ?? []) {
        assert.ok(adj.delta <= 0, `${cell.cellId} ${adj.signal} +${adj.delta}`);
      }
    }
    // Headline vs the recorded v2 baseline (4.9 / 4.3 / 4.5).
    assert.ok(report.stats.average! <= 4.9, `avg ${report.stats.average}`);
    assert.ok(report.coreExcludingNightAverage! <= 4.3);
    assert.ok(report.stats.worstQuartile.average! <= 4.5);
  });

  it('finance anchor ceiling: no dimension exceeds its live counterpart', () => {
    const finance = runDryPanel().cells[0];
    assert.equal(finance.cellId, 'finance-verdict');
    assert.ok(finance.score.overall! <= CALIBRATION_ANCHORS_B20.financeLiveOverall);
    for (const dim of PANEL_DIMENSIONS) {
      assert.ok(
        finance.score.dimensions[dim]! <=
          CALIBRATION_ANCHORS_B20.financeLiveDimensions[dim],
        `finance ${dim} ${finance.score.dimensions[dim]} > live ${CALIBRATION_ANCHORS_B20.financeLiveDimensions[dim]}`
      );
    }
  });

  it('passing machinery earns no bonus (all-green v3 signals == v2)', () => {
    const base = collectDryAuditInputs(AVERAGE_PANEL_CELLS[0]);
    const green = scoreDryFromAudits({
      ...base,
      captionGrammarBlockingShare: 0,
      captionGrammarWarningShare: 0,
      intakeBindingReady: true,
      firstThreeMotionPass: true,
      geometryCoverSafe: true,
      geometryCaptionZoneViolationCount: 0,
      floorFailingGuarantees: [],
      floorCatastrophicGuarantees: [],
      soundDuckMeasured: true,
      stockLicenceUnrecordedShare: 0,
      // Batch 26E v4 green: passing B21-B25 machinery earns no bonus.
      scriptPayoffVerdict: 'paid',
      scriptCoherenceVisualFlaggedShare: 0,
      figureUntracedCount: 0,
      figureWeakCount: 0,
      captionGrammarConfidence: 'explicit',
      audioHookVerdict: 'pass',
      firstFrameHookTextStatus: 'pass',
      nicheResolvedId: 'finance',
    });
    const v2 = scoreDryFromAuditsV2(base);
    assert.deepEqual(green.dimensions, v2.dimensions);
    assert.equal(green.overall, v2.overall);
  });

  it('absent v3 signals fail closed, never pass silently', () => {
    const base = collectDryAuditInputs(AVERAGE_PANEL_CELLS[3]); // tech-demo, BGM
    const {
      captionGrammarBlockingShare: _g,
      intakeBindingReady: _i,
      firstThreeMotionPass: _m,
      geometryCoverSafe: _geo,
      ...stripped
    } = base;
    const unmeasured = scoreDryFromAudits(stripped);
    const measured = scoreDryFromAudits(base);
    assert.ok(unmeasured.dimensions.soundOff! < measured.dimensions.soundOff!);
    assert.ok(unmeasured.dimensions.hook! <= measured.dimensions.hook!);
    assert.match(
      unmeasured.evidence.soundOff,
      /unmeasured — fail-closed/
    );
  });
});

describe('batch20c signal wiring (breaking a signal moves the score)', () => {
  const base = collectDryAuditInputs(AVERAGE_PANEL_CELLS[0]); // finance

  it('caption grammar blocking share lowers sound-off', () => {
    const clean = scoreDryFromAudits({
      ...base,
      captionGrammarBlockingShare: 0,
      captionGrammarWarningShare: 0,
    });
    const blocked = scoreDryFromAudits({
      ...base,
      captionGrammarBlockingShare: 1,
      captionGrammarWarningShare: 0,
    });
    assert.ok(blocked.dimensions.soundOff! < clean.dimensions.soundOff!);
  });

  it('intake non-binding and static scene 1 each lower hook', () => {
    const ready = scoreDryFromAudits({
      ...base,
      intakeBindingReady: true,
      firstThreeMotionPass: true,
    });
    const noIntake = scoreDryFromAudits({
      ...base,
      intakeBindingReady: false,
      firstThreeMotionPass: true,
    });
    const staticScene = scoreDryFromAudits({
      ...base,
      intakeBindingReady: true,
      firstThreeMotionPass: false,
    });
    assert.ok(noIntake.dimensions.hook! < ready.dimensions.hook!);
    assert.ok(staticScene.dimensions.hook! < ready.dimensions.hook!);
  });

  it('unsafe geometry lowers sound-off; measured ducking raises sound vs unmeasured', () => {
    const safe = scoreDryFromAudits({
      ...base,
      geometryCoverSafe: true,
      geometryCaptionZoneViolationCount: 0,
    });
    const unsafe = scoreDryFromAudits({
      ...base,
      geometryCoverSafe: false,
      geometryCaptionZoneViolationCount: 2,
    });
    assert.ok(unsafe.dimensions.soundOff! < safe.dimensions.soundOff!);

    const bgm = collectDryAuditInputs(AVERAGE_PANEL_CELLS[1]); // fitness, BGM
    const duckMeasured = scoreDryFromAudits({ ...bgm, soundDuckMeasured: true });
    const duckUnmeasured = scoreDryFromAudits({ ...bgm, soundDuckMeasured: false });
    assert.ok(duckUnmeasured.dimensions.sound! < duckMeasured.dimensions.sound!);
    // Measured ducking still cannot exceed v2 (no bonus).
    assert.ok(
      duckMeasured.dimensions.sound! <=
        scoreDryFromAuditsV2(bgm).dimensions.sound!
    );
  });

  it('stock licence-unrecorded share lowers originality; floor captions failure lowers sound-off', () => {
    const recorded = scoreDryFromAudits({ ...base, stockLicenceUnrecordedShare: 0 });
    const unrecorded = scoreDryFromAudits({ ...base, stockLicenceUnrecordedShare: 1 });
    assert.ok(unrecorded.dimensions.originality! < recorded.dimensions.originality!);

    const floorOk = scoreDryFromAudits({ ...base, floorFailingGuarantees: [] });
    const floorBad = scoreDryFromAudits({
      ...base,
      floorFailingGuarantees: ['captions_present'],
    });
    assert.ok(floorBad.dimensions.soundOff! < floorOk.dimensions.soundOff!);
  });

  it('fixture-level break: noun-label captions raise grammar blocking and lower sound-off', () => {
    const cell = AVERAGE_PANEL_CELLS[6]; // business (list_verdict, 0% blocking)
    const original = collectDryAuditInputs(cell);
    const brokenFixture = {
      ...cell.currentTypical,
      scenes: cell.currentTypical.scenes.map((scene) => ({
        ...scene,
        onScreenCaption: 'cafe · tables · queue',
      })),
    };
    const broken = collectDryAuditInputs(cell, brokenFixture);
    assert.ok(
      broken.captionGrammarBlockingShare! > original.captionGrammarBlockingShare!
    );
    assert.ok(
      scoreDryFromAudits(broken).dimensions.soundOff! <
        scoreDryFromAudits(original).dimensions.soundOff!
    );
  });

  it('fixture-level break: vague buyer detail loses intake binding', () => {
    const cell = AVERAGE_PANEL_CELLS[0];
    const vague = collectDryAuditInputs({
      ...cell,
      buyerDetailFixture: 'TEST-SUPPLIED: money tips for everyone',
    });
    assert.equal(vague.intakeBindingReady, false);
    assert.equal(vague.stakeHookGeneratorBinding, 'non_binding');
  });
});

describe('batch20c problem hunt', () => {
  it('ranked list is in the report and names the observed blind spots', () => {
    assert.ok(BATCH20_PROBLEM_HUNT.length >= 8);
    const text = formatDryPanelReport(runDryPanel());
    assert.match(text, /problem hunt, ranked for batch 21/);
    assert.match(text, /Fixture gaming/);
    assert.match(text, /talking_head_finance grammar/);
    assert.match(text, /Night is author-declared/);
    assert.match(text, /n=1 anchor fragility/);
  });
});
