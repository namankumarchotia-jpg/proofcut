/**
 * Batch 23C — sampled-fixture scored panel cells + night/geometry
 * measurement from rendered-frame pixels. Dry, local, no provider
 * calls. Authored and sampled averages are reported separately,
 * never blended; absent signals fail closed (night unmeasured =
 * null dimension, pixel geometry unmeasured = disclosed penalty,
 * empty cells named). No fabricated scores: every number below is
 * the dry proxy v3 machinery over the stated inputs.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AVERAGE_PANEL_CELLS, runDryPanel } from './averagePanel';
import { sampleFixtureFromRun } from './panelFixtureSampler';
import {
  formatAuthoredVsSampledReport,
  runAuthoredVsSampledPanel,
  runSampledPanel,
  scoreSampledFixture,
} from './sampledPanelScoring';
import {
  auditNightFromFrames,
  auditPixelGeometry,
  luminanceStats,
  pixelGridFromRgbBytes,
  type PixelGrid,
  type SceneFrameInput,
} from './framePixelSampling';
import type { ReelRun, ReelScene } from '../types/studio';

function scene(partial: Partial<ReelScene>): ReelScene {
  return {
    sceneNumber: 1,
    durationSec: 3,
    visualSourceType: 'licensed_stock',
    visualDescription: 'stock gym wide shot',
    onScreenCaption: 'knees cave first',
    voiceoverLine: 'Your knees cave in before depth',
    soundCue: 'soft whoosh on the cut',
    safeZoneNote: '',
    fallbackRung: 'candidate',
    ...partial,
  } as ReelScene;
}

function run(partial: Partial<ReelRun>): ReelRun {
  return {
    id: 'run-sampled-1',
    createdAt: '2026-12-14T10:00:00.000Z',
    hook: '22 of 30 beginners did this',
    buyerDetail: 'coach filmed 30 beginner squats in one week and 22 had knees caving in',
    audioVoicePath: 'human_take',
    approvalStatus: 'blocked_failed_critique',
    decision: 'made',
    musicTrack: { title: 'bed' },
    scenes: [
      scene({ sceneNumber: 1, visualAssetId: 'asset-1' }),
      scene({
        sceneNumber: 2,
        visualSourceType: 'text_card',
        fallbackRung: 'text_card',
        onScreenCaption: 'brace, then sit back',
        voiceoverLine: 'Brace first, then sit between your heels',
      }),
      scene({
        sceneNumber: 3,
        visualAssetId: 'asset-3',
        onScreenCaption: 'film one set, check knees',
        voiceoverLine: 'Film one set and check your knees',
      }),
    ],
    stockLicencePicks: [
      {
        sceneNumber: 1,
        assetId: 'asset-1',
        rung: 'candidate',
        visualSourceType: 'licensed_stock',
        licence: 'Pexels License',
        licenceUnknown: false,
        commercialAllowed: true,
        nonCommercial: false,
        noDerivatives: false,
        source: 'Pexels',
        creatorCredit: 'A. Creator',
        sourcePageUrl: null,
        provenanceNote: 'verbatim',
      },
      {
        sceneNumber: 3,
        assetId: 'asset-3',
        rung: 'candidate',
        visualSourceType: 'licensed_stock',
        licence: 'Pexels License',
        licenceUnknown: false,
        commercialAllowed: true,
        nonCommercial: false,
        noDerivatives: false,
        source: 'Pexels',
        creatorCredit: 'B. Creator',
        sourcePageUrl: null,
        provenanceNote: 'verbatim',
      },
    ],
    ...partial,
  } as ReelRun;
}

const fitnessSpec = {
  cellId: 'fitness-list',
  niche: 'fitness coaching',
  format: 'mistake list, 5 points',
  topic: 'Squat form mistakes for beginners',
};

function sampledFixture(partial: Partial<ReelRun> = {}) {
  const result = sampleFixtureFromRun(run(partial), fitnessSpec);
  assert.ok('fixture' in result, 'fixture must sample');
  if (!('fixture' in result)) throw new Error('unreachable');
  return result.fixture;
}

/** 108x192 grid: uniform ground, optional caption-zone text ink. */
function grid(ground: number, withText: boolean): PixelGrid {
  const width = 108;
  const height = 192;
  const luminance = new Array<number>(width * height).fill(ground);
  if (withText) {
    // Caption zone y 896..1144/1920 -> rows 90..114, x 12..89.
    for (let y = 90; y < 114; y++) {
      for (let x = 12; x < 89; x++) {
        if ((x + y) % 10 === 0) luminance[y * width + x] = ground > 0.5 ? 0.02 : 0.95;
      }
    }
  }
  return { width, height, luminance, provenance: 'test grid (synthetic pixels)' };
}

function frames(grids: Array<PixelGrid | null>): SceneFrameInput[] {
  return grids.map((g, i) => ({
    sceneNumber: i + 1,
    durationSec: 3,
    grid: g,
  }));
}

describe('batch23c sampled scoring through dry machinery', () => {
  it('authored panel: avg 4.6 over 8 authored cells (21 Dec caption figure recalibration)', () => {
    const authored = runDryPanel();
    // 21 Dec caption figure value-normalisation: batch35 digit-only mismatch false-positived digit captions vs spelled-out voice figures of the same value (e.g. ₹40,000/forty thousand, 22 of 30/twenty two of thirty); true corruption still flags (two != 22). SoundOff-driven recalibration, not reel change; hook/originality unchanged weakest.
    assert.equal(authored.stats.average, 4.6);
    assert.equal(authored.stats.completeCells, 8);
  });

  it('sampled cell without frames: night null, overall null, core scored, provenance carried', () => {
    const result = scoreSampledFixture(sampledFixture());
    assert.equal(result.provenance.runId, 'run-sampled-1');
    assert.equal(result.provenance.source, 'sampled_from_run_record');
    assert.equal(result.score.dimensions.night, null); // unmeasured, never assumed dark
    assert.equal(result.score.overall, null); // cannot enter a sampled average
    assert.ok(result.score.coreExcludingNight !== null);
    assert.equal(result.night.verdict, 'unmeasured');
    assert.match(result.score.evidence.night, /UNMEASURED/);
    assert.ok(result.missingSignals.some((s) => /night luminance/.test(s)));
    assert.ok(result.missingSignals.some((s) => /pixel geometry/.test(s)));
    // Pixel geometry absent = fail-closed -0.25, same as absent rapid read.
    const pixelAdj = result.adjustments.find((a) => a.signal === 'pixel_geometry');
    assert.equal(pixelAdj?.delta, -0.25);
    for (const adj of result.adjustments) assert.ok(adj.delta <= 0);
  });

  it('sampled cell with full dark frame coverage: night measured, overall complete, no pixel penalty', () => {
    const result = scoreSampledFixture(sampledFixture(), {
      frames: frames([grid(0.05, true), grid(0.05, true), grid(0.05, true)]),
    });
    assert.equal(result.night.verdict, 'pass');
    assert.equal(result.night.brightShare, 0);
    assert.ok(result.score.dimensions.night !== null);
    assert.ok(result.score.overall !== null);
    assert.equal(
      result.adjustments.find((a) => a.signal === 'pixel_geometry')?.delta,
      0
    );
    assert.ok(result.pixelGeometry.every((g) => g.verdict === 'pass'));
    assert.match(result.score.evidence.night, /measured glare share 0/);
  });

  it('bright frames: glare share measured, night verdict fail, night score drops', () => {
    const dark = scoreSampledFixture(sampledFixture(), {
      frames: frames([grid(0.05, true), grid(0.05, true), grid(0.05, true)]),
    });
    const bright = scoreSampledFixture(sampledFixture(), {
      frames: frames([grid(0.9, true), grid(0.9, true), grid(0.9, true)]),
    });
    assert.equal(bright.night.verdict, 'fail');
    assert.equal(bright.night.brightShare, 1);
    assert.ok(
      (bright.score.dimensions.night ?? 10) < (dark.score.dimensions.night ?? 0)
    );
  });

  it('partial frame coverage fails closed: night still null', () => {
    const result = scoreSampledFixture(sampledFixture(), {
      frames: frames([grid(0.05, true), null, grid(0.05, true)]),
    });
    assert.equal(result.night.measured, true);
    assert.deepEqual(result.night.unmeasuredScenes, [2]);
    assert.equal(result.score.dimensions.night, null);
    assert.equal(result.score.overall, null);
  });

  it('luminance jumps at cuts are priced as a disclosed night penalty', () => {
    const result = scoreSampledFixture(sampledFixture(), {
      frames: frames([grid(0.05, true), grid(0.9, true), grid(0.05, true)]),
    });
    assert.equal(result.night.luminanceJumps.length, 2);
    const jumpAdj = result.adjustments.find(
      (a) => a.signal === 'night_luminance_jumps'
    );
    assert.equal(jumpAdj?.delta, -0.4);
  });

  it('recorded stock licence replaces unrecorded read verbatim; unrecorded keeps penalty', () => {
    const recorded = scoreSampledFixture(sampledFixture());
    assert.equal(recorded.auditInputs?.stockLicenceUnrecordedShare, 0);
    assert.match(
      recorded.auditInputs?.sourcingRungStates.join(' ') ?? '',
      /licence recorded on run: Pexels License/
    );
    const unrecorded = scoreSampledFixture(
      sampledFixture({ stockLicencePicks: undefined })
    );
    assert.ok((unrecorded.auditInputs?.stockLicenceUnrecordedShare ?? 0) > 0);
    assert.ok(
      (unrecorded.score.dimensions.originality ?? 10) <=
        (recorded.score.dimensions.originality ?? 0)
    );
  });

  it('invalid scene duration: cell incomplete, named, nothing invented', () => {
    const fixture = sampledFixture();
    fixture.scenes[1].durationSec = 0;
    const result = scoreSampledFixture(fixture);
    assert.equal(result.score.overall, null);
    assert.equal(result.score.coreExcludingNight, null);
    assert.ok(result.missingSignals.some((s) => /invalid scene duration/.test(s)));
  });
});

describe('batch23c authored vs sampled reporting', () => {
  it('no eligible runs: sampled empty, cells named, average null, authored still 4.6', () => {
    const specs = AVERAGE_PANEL_CELLS.map((c) => ({
      cellId: c.id,
      niche: c.niche,
      format: c.format,
      topic: c.topic,
    }));
    const report = runAuthoredVsSampledPanel(
      [run({ buyerDetail: undefined })],
      specs
    );
    assert.equal(report.authored.stats.average, 4.6); // 21 Dec caption figure recalibration (see above)
    assert.equal(report.authored.stats.completeCells, 8);
    assert.equal(report.sampled.cells.length, 0);
    assert.equal(report.sampled.stats.average, null);
    assert.equal(report.sampled.emptyCellIds.length, 8);
    assert.ok(report.sampled.rejections.length > 0);
    assert.ok(
      report.sampled.rejections.every((r) =>
        r.missingSignals.some((s) => /buyerDetail/.test(s))
      )
    );
    // No blended average exists on the report shape.
    assert.ok(!('blended' in report) && !('combinedAverage' in report));
    const text = formatAuthoredVsSampledReport(report);
    assert.match(text, /AUTHORED dry panel.*average 4\.6 \/ 10 over 8\/8/);
    assert.match(text, /SAMPLED dry panel: average n\/a/);
    assert.match(text, /empty cells.*finance-verdict/);
    assert.match(text, /buyerDetail: \d+/);
    assert.match(text, /NEVER blended/);
  });

  it('sampled average counts only complete cells; incomplete named', () => {
    const specs = [fitnessSpec];
    const noFrames = runSampledPanel([run({})], specs);
    assert.equal(noFrames.cells.length, 1);
    assert.equal(noFrames.stats.completeCells, 0);
    assert.equal(noFrames.stats.average, null);
    assert.deepEqual(noFrames.stats.incompleteCellIds, ['fitness-list']);
    assert.ok(noFrames.coreExcludingNightAverage !== null);

    const withFrames = runSampledPanel([run({})], specs, {
      framesByRunId: {
        'run-sampled-1': frames([grid(0.05, true), grid(0.05, true), grid(0.05, true)]),
      },
    });
    assert.equal(withFrames.stats.completeCells, 1);
    assert.equal(
      withFrames.stats.average,
      withFrames.cells[0].score.overall
    );
    const text = formatAuthoredVsSampledReport({
      authored: runDryPanel(),
      sampled: withFrames,
      disclosure: 'test',
    });
    assert.match(text, /provenance: run run-sampled-1/);
    assert.match(text, /SAMPLED dry panel: average [\d.]+ \/ 10 over 1 complete of 1/);
  });
});

describe('batch23c frame pixel sampling fail-closed', () => {
  it('luminance stats: absent/low-coverage unmeasured, never dark by default', () => {
    assert.equal(luminanceStats([]).measured, false);
    assert.equal(luminanceStats([null, null, 0.5]).measured, false);
    const ok = luminanceStats([0.1, 0.2, 0.3, 0.4]);
    assert.equal(ok.measured, true);
    assert.equal(ok.mean, 0.25);
    assert.equal(luminanceStats([2, -1, Number.NaN]).measured, false);
  });

  it('raw luminance samples feed night audit; absent scenes unmeasured', () => {
    const { audit } = auditNightFromFrames([
      { sceneNumber: 1, durationSec: 3, luminanceSamples: [0.05, 0.06, 0.04] },
      { sceneNumber: 2, durationSec: 3 },
    ]);
    assert.equal(audit.measured, true);
    assert.deepEqual(audit.unmeasuredScenes, [2]);
    assert.equal(audit.verdict, 'fail'); // partial cannot pass
    const none = auditNightFromFrames([{ sceneNumber: 1, durationSec: 3 }]);
    assert.equal(none.audit.verdict, 'unmeasured');
    assert.equal(none.audit.brightShare, null);
  });

  it('pixel geometry: no grid unmeasured, uniform grid fail, text grid pass', () => {
    assert.equal(auditPixelGeometry(null).verdict, 'unmeasured');
    assert.equal(auditPixelGeometry(undefined).measured, false);
    const uniform = auditPixelGeometry(grid(0.05, false));
    assert.equal(uniform.verdict, 'fail');
    assert.match(uniform.issues.join(' '), /no readable-text pixel evidence/);
    const text = auditPixelGeometry(grid(0.05, true));
    assert.equal(text.verdict, 'pass');
    assert.ok(text.textZones.includes('caption'));
    assert.match(text.disclosure, /no OCR/);
    const sparse: PixelGrid = {
      width: 108,
      height: 192,
      luminance: new Array(108 * 192).fill(null),
      provenance: 'test sparse',
    };
    assert.equal(auditPixelGeometry(sparse).verdict, 'unmeasured');
  });

  it('RGB byte grid: correct length measures, short bytes empty/unmeasured', () => {
    const bytes = new Uint8Array(4 * 4 * 3).fill(255);
    const white = pixelGridFromRgbBytes({
      width: 4,
      height: 4,
      bytes,
      provenance: 'test rgb',
    });
    assert.equal(white.luminance.length, 16);
    assert.ok(white.luminance.every((v) => v !== null && v > 0.99));
    const short = pixelGridFromRgbBytes({
      width: 4,
      height: 4,
      bytes: new Uint8Array(10),
      provenance: 'test rgb short',
    });
    assert.equal(short.luminance.length, 0);
    assert.equal(auditPixelGeometry(short).verdict, 'unmeasured');
  });
});
