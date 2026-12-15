/**
 * Sampled-fixture panel scoring (batch 23C, 14 Dec 2026).
 *
 * Batch 22B added panelFixtureSampler: real ReelRun records sampled
 * into panel fixtures with provenance, fail-closed, empty cells
 * named — but sampled fixtures were never SCORED. The dry panel
 * (averagePanel.ts) still measured only hand-authored fixtures, so
 * real-run failure modes (repair loops, truncation, sourcing
 * failure) stayed invisible to the headline number.
 *
 * This module scores sampled fixtures through the SAME dry machinery
 * (collectDryAuditInputs + scoreDryFromAudits, proxy v4 since batch
 * 26E: script gate/figure/approval/mode/niche signals recomputed
 * from the sampled scenes, declared point count carried from the
 * run config, persisted scriptAudit presence disclosed never
 * trusted) and reports
 * authored vs sampled averages SEPARATELY, with cell counts. There
 * is deliberately no blended average anywhere in the report type:
 * authored fixtures are invented clean-ish scripts, sampled fixtures
 * are real runs — pooling them would hide exactly the gap this
 * exists to expose.
 *
 * Fail-closed rules for sampled absent signals (same house style as
 * authored v3: absent = disclosed penalty or unmeasured, never a
 * pass, never a default):
 * - Night: run records carry no bright/luminance signal
 *   (brightVisual null in the sampler). Without rendered-frame
 *   luminance for EVERY scene, the night dimension is null
 *   (unmeasured) and the cell overall is null — the cell cannot
 *   contribute to a sampled average on a declared-dark assumption.
 *   Core-excluding-night is still reported. With full frame
 *   coverage, measured glare share replaces declared bright share
 *   in the same night formula; luminance jumps at cuts are priced
 *   as a disclosed penalty.
 * - Pixel geometry: no frame grids = verdict 'unmeasured' plus the
 *   same -0.25 fail-closed sound-off penalty the v3 proxy charges
 *   for an absent rapid-stack geometry read. Measured frames with
 *   no text-zone evidence price -0.5 x failing-scene share.
 *   (Authored cells carry no pixel read yet — disclosed asymmetry;
 *   sampled-vs-authored comparison must carry that caveat.)
 * - Stock licence: the run's stockLicencePicks snapshot, when
 *   present, replaces the authored "licence not recorded" read for
 *   those scenes (recorded string verbatim, never upgraded to a
 *   commercial-use claim). Unrecorded stock keeps the v3 penalty.
 * - Invalid scene durations (<=0 / non-finite) make the cell
 *   incomplete with named missing signals instead of scoring
 *   arithmetic over invented durations.
 *
 * Buyer detail in a sampled fixture is that run's own persisted
 * detail: measurement only, provenance-labelled, never relabelled
 * TEST-SUPPLIED, never shipped in a buyer reel. Nothing here calls
 * a provider, publishes, or touches the approval gate.
 */
import {
  AVERAGE_PANEL_CELLS,
  collectDryAuditInputs,
  mean,
  runDryPanel,
  scoreDryFromAudits,
  summarisePanelScores,
  PANEL_DIMENSIONS,
  type DryAuditInputs,
  type DryCellScore,
  type DryPanelReport,
  type FixtureReel,
  type PanelCell,
  type PanelDimension,
  type PanelStats,
} from './averagePanel';
import {
  samplePanelFixtures,
  type CellSamplingSpec,
  type FixtureSamplingRejection,
  type SampledPanelFixture,
} from './panelFixtureSampler';
import {
  auditNightFromFrames,
  auditPixelGeometry,
  type PixelGeometryAudit,
  type SceneFrameInput,
} from './framePixelSampling';
import type { NightLuminanceAudit } from './nightLuminance';
import type { ReelRun } from '../types/studio';
import { captionHasSensitivePattern, stripCaptionInvisible } from './captionRules';

// Batch 68 owner fix (batch67 hunt #6): formatAuthoredVsSampledReport
// threw on null/forged reports and could quote a forged average.
// Reports are shape/consistency-validated and text-screened (NFKC /
// invisible-stripped / separator-normalised) before any number is
// quoted; corrupt reports read withheld with no echo and no
// average. Authored/sampled populations stay unblended with counts.
const INVISIBLE_B68 = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CLAIM_B68 = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b|\bcc by (nc|nd)\b|\bnon commercial\b|\bpersonal use only\b/i;
const LICENCE_CLAIM_B68 = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b/i;
const INJECTION_B68 = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i;
const isRecB68 = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
function foldedB68(v: string): string {
  const folded = stripCaptionInvisible(v.normalize('NFKC')).replace(/[-_/]+/g, ' ');
  return folded.replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
}
function unsafeTextB68(v: unknown, max: number, licence = false): boolean {
  if (typeof v !== 'string' || v.length > max
    || INVISIBLE_B68.test(v.replace(/[\t\n\r]/g, ''))) return true;
  const folded = foldedB68(v);
  return captionHasSensitivePattern(v)
    || (licence ? LICENCE_CLAIM_B68 : CLAIM_B68).test(folded)
    || INJECTION_B68.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}
const cleanTextB68 = (v: unknown, max: number): string =>
  typeof v === 'string' && v.trim() && !unsafeTextB68(v, max) ? v.trim() : '';
const scoreOkB68 = (v: unknown): boolean =>
  v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10);
const idOkB68 = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(v)
  && !unsafeTextB68(v, 80);

export const SAMPLED_PANEL_LABEL =
  'SAMPLED PANEL — dry proxy v4 over fixtures sampled from real run records ' +
  '(provenance per cell). NOT a live critique, NOT authored fixtures, and ' +
  'NEVER blended with the authored average: the two populations are reported ' +
  'side by side with cell counts, or not at all.';

export interface SampledAdjustment {
  signal: string;
  dimension: PanelDimension;
  /** Always <= 0: batch-23 reads never inflate the v3 score. */
  delta: number;
  reason: string;
}

export interface SampledCellResult {
  cellId: string;
  /** Full sampler provenance: run id, dates, field origins, missing. */
  provenance: SampledPanelFixture['provenance'];
  niche: string;
  format: string;
  topic: string;
  voiceMode: SampledPanelFixture['voiceMode'];
  /** Named absent signals for this cell (fail-closed, disclosed). */
  missingSignals: string[];
  auditInputs: DryAuditInputs | null;
  score: DryCellScore;
  night: NightLuminanceAudit;
  /** Per-scene pixel geometry; empty when no frame grids supplied. */
  pixelGeometry: PixelGeometryAudit[];
  adjustments: SampledAdjustment[];
}

export interface SampledPanelReport {
  kind: 'sampled_dry_proxy';
  isLive: false;
  label: string;
  /** Cells the caller asked to sample. */
  requestedCells: number;
  cells: SampledCellResult[];
  /** Cells with no eligible run — named, never substituted. */
  emptyCellIds: string[];
  rejections: FixtureSamplingRejection[];
  stats: PanelStats;
  coreExcludingNightAverage: number | null;
  disclosure: string;
}

const clampScore = (v: number) => Math.round(Math.min(10, Math.max(1, v)) * 10) / 10;
const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Adapt a sampled fixture to the PanelCell/FixtureReel shapes the
 * dry machinery consumes. brightVisual is set false ONLY as a
 * placeholder for the type: scoring replaces it with measured glare
 * share or nulls the night dimension — it is never read as dark.
 */
export function sampledFixtureToPanelCell(fixture: SampledPanelFixture): {
  cell: PanelCell;
  fixtureReel: FixtureReel;
} {
  if (!isRecB68(fixture) || !idOkB68(fixture.cellId)
    || !Array.isArray(fixture.scenes) || fixture.scenes.length > 200
    || !isRecB68(fixture.provenance)
    || !Array.isArray(fixture.provenance.missingSignals)) {
    const fixtureReel: FixtureReel = {
      hook: '', voiceMode: 'human_take',
      hasBgm: false, sfxPlanned: false,
      weaknessBasis: ['sampled fixture withheld — corrupt or sensitive shape, unmeasured'],
      scenes: [],
    };
    return {
      fixtureReel,
      cell: {
        id: 'withheld-cell', label: 'withheld-cell', topic: '', format: '',
        niche: '', buyerDetailFixture: '',
        buyerDetailProvenance:
          'test-supplied fixture (invented for measurement; not a real buyer)' as PanelCell['buyerDetailProvenance'],
        expectedDimensions: Object.fromEntries(
          PANEL_DIMENSIONS.map((dim) => [dim, 'withheld fixture — unmeasured']),
        ) as PanelCell['expectedDimensions'],
        currentTypical: fixtureReel,
      },
    };
  }
  const authored = AVERAGE_PANEL_CELLS.find((c) => c.id === fixture.cellId);
  const fixtureReel: FixtureReel = {
    hook: fixture.hook,
    voiceMode: fixture.voiceMode,
    hasBgm: fixture.hasBgm,
    sfxPlanned: fixture.sfxPlanned,
    declaredPointCount: fixture.declaredPointCount ?? undefined,
    weaknessBasis: [
      fixture.provenance.disclosure,
      ...fixture.provenance.missingSignals.map((s) => `missing signal: ${s}`),
    ],
    scenes: fixture.scenes.map((scene) => ({
      voiceoverLine: scene.voiceoverLine,
      onScreenCaption: scene.onScreenCaption,
      visualDescription: scene.visualDescription,
      visualKind: scene.visualKind,
      brightVisual: false, // placeholder; see module header — never scored as dark
      soundCue: scene.soundCue,
      durationSec: scene.durationSec,
    })),
  };
  const cell: PanelCell = {
    id: fixture.cellId,
    label: authored?.label ?? fixture.cellId,
    topic: fixture.topic,
    format: fixture.format,
    niche: fixture.niche,
    // The run's own persisted detail, verbatim. NOT test-supplied;
    // validatePanelCells (authored-only) must not be run on this.
    buyerDetailFixture: fixture.buyerDetail,
    buyerDetailProvenance:
      'test-supplied fixture (invented for measurement; not a real buyer)' as PanelCell['buyerDetailProvenance'],
    expectedDimensions:
      authored?.expectedDimensions ??
      (Object.fromEntries(
        PANEL_DIMENSIONS.map((dim) => [
          dim,
          'No authored cell with this id: expected-dimension text not defined for sampled-only cell (disclosed, not invented).',
        ])
      ) as PanelCell['expectedDimensions']),
    currentTypical: fixtureReel,
  };
  return { cell, fixtureReel };
}

function incompleteScore(reason: string): DryCellScore {
  const dimensions = Object.fromEntries(
    PANEL_DIMENSIONS.map((dim) => [dim, null])
  ) as DryCellScore['dimensions'];
  return {
    dimensions,
    overall: null,
    coreExcludingNight: null,
    evidence: Object.fromEntries(
      PANEL_DIMENSIONS.map((dim) => [dim, `unmeasured: ${reason}`])
    ) as DryCellScore['evidence'],
  };
}

/**
 * Score one sampled fixture through the dry proxy v4 machinery.
 * `frames` optionally supplies rendered-frame grids/samples per
 * scene (sceneNumber + durationSec + grid) for night + pixel
 * geometry measurement; absent frames fail closed as documented.
 */
export function scoreSampledFixture(
  fixture: SampledPanelFixture,
  opts: { frames?: readonly SceneFrameInput[] } = {}
): SampledCellResult {
  const fixtureOk = isRecB68(fixture) && idOkB68(fixture.cellId)
    && Array.isArray(fixture.scenes) && fixture.scenes.length <= 200
    && fixture.scenes.every((scene) => isRecB68(scene))
    && isRecB68(fixture.provenance)
    && Array.isArray(fixture.provenance.missingSignals)
    && cleanTextB68(fixture.niche, 120).length > 0
    && cleanTextB68(fixture.format, 120).length > 0
    && !unsafeTextB68(fixture.topic, 300);
  if (!fixtureOk) {
    const { audit: night } = auditNightFromFrames([]);
    const reason = 'sampled fixture corrupt or withheld — cell incomplete, unmeasured';
    return {
      cellId: 'withheld-cell',
      provenance: {
        runId: 'withheld', runCreatedAt: '', approvalStatus: 'withheld',
        missingSignals: [reason], disclosure: reason,
      } as SampledPanelFixture['provenance'],
      niche: 'withheld', format: 'withheld', topic: '',
      voiceMode: 'human_take',
      missingSignals: [reason],
      auditInputs: null,
      score: incompleteScore(reason),
      night, pixelGeometry: [], adjustments: [],
    };
  }
  const missingSignals = fixture.provenance.missingSignals
    .slice(0, 100)
    .map((signal) => (typeof signal === 'string' && signal.trim()
      && !unsafeTextB68(signal, 1000)
      ? signal : 'missing signal withheld (corrupt or sensitive text)'));
  const safeOpts = isRecB68(opts) ? opts : {};
  const frames: readonly SceneFrameInput[] =
    (Array.isArray(safeOpts.frames) && safeOpts.frames.length <= 500
      ? safeOpts.frames : undefined) ??
    fixture.scenes.map((scene, i) => ({
      sceneNumber: i + 1,
      durationSec: scene.durationSec,
    }));
  const { audit: night } = auditNightFromFrames(frames);
  const pixelGeometry = frames
    .filter((f) => f.grid)
    .map((f) => auditPixelGeometry(f.grid));
  const adjustments: SampledAdjustment[] = [];

  const invalidDurations = fixture.scenes
    .map((scene, i) => ({ scene: i + 1, durationSec: scene.durationSec }))
    .filter((s) => typeof s.durationSec !== 'number'
      || !Number.isFinite(s.durationSec) || s.durationSec <= 0 || s.durationSec > 3600);
  if (invalidDurations.length) {
    const reason =
      `invalid scene duration(s) at scene(s) ${invalidDurations.map((s) => s.scene).join(', ')} ` +
      '(values withheld) — cell incomplete, durations never invented';
    missingSignals.push(reason);
    return {
      cellId: fixture.cellId,
      provenance: fixture.provenance,
      niche: fixture.niche,
      format: fixture.format,
      topic: fixture.topic,
      voiceMode: fixture.voiceMode,
      missingSignals,
      auditInputs: null,
      score: incompleteScore(reason),
      night,
      pixelGeometry,
      adjustments,
    };
  }

  const emptyTextScenes = fixture.scenes.filter(
    (s) => typeof s.voiceoverLine !== 'string' || !s.voiceoverLine.trim()
      || typeof s.onScreenCaption !== 'string' || !s.onScreenCaption.trim()
  ).length;
  if (emptyTextScenes) {
    missingSignals.push(
      `${emptyTextScenes}/${fixture.scenes.length} scene(s) with empty voiceover or caption (priced by caption/floor audits, disclosed here)`
    );
  }

  const { cell, fixtureReel } = sampledFixtureToPanelCell(fixture);
  const inputs = collectDryAuditInputs(cell, fixtureReel);

  // Stock licence: recorded snapshot replaces the authored
  // "not recorded" read scene by scene; unrecorded keeps penalty.
  const stockScenes = fixture.scenes
    .map((scene, i) => ({ scene, index: i }))
    .filter(({ scene }) => scene.visualKind === 'stock');
  const licenceRecorded = (scene: SampledPanelFixture['scenes'][number]): boolean =>
    typeof scene.stockLicence === 'string' && scene.stockLicence.trim().length > 0
    && !unsafeTextB68(scene.stockLicence, 500, true);
  const unrecordedStock = stockScenes.filter(({ scene }) => !licenceRecorded(scene));
  inputs.stockLicenceUnrecordedShare =
    fixture.scenes.length > 0 ? unrecordedStock.length / fixture.scenes.length : 0;
  inputs.sourcingRungStates = inputs.sourcingRungStates.map((state, i) => {
    const scene = fixture.scenes[i];
    return scene.visualKind === 'stock' && licenceRecorded(scene)
      ? `scene ${i + 1}: stock (licence recorded on run: ${scene.stockLicence}; verbatim, not a commercial-use claim)`
      : state;
  });

  // Night: full frame coverage -> measured glare share feeds the
  // same night formula; anything less -> night unmeasured (null).
  const nightFullyMeasured =
    night.measured && night.unmeasuredScenes.length === 0 && night.brightShare !== null;
  if (nightFullyMeasured) {
    inputs.brightShare = night.brightShare!;
    inputs.nightLuminanceMeasured = true;
    inputs.nightLuminanceDisclosure = night.disclosure;
  } else {
    missingSignals.push(
      `night luminance not fully measured (${night.disclosure}) — night dimension unmeasured, overall null, never assumed dark`
    );
  }

  const score = scoreDryFromAudits(inputs);

  // Pixel geometry adjustment (penalty/disclosed-zero only).
  if (!pixelGeometry.length) {
    adjustments.push({
      signal: 'pixel_geometry',
      dimension: 'soundOff',
      delta: -0.25,
      reason:
        'pixel geometry UNMEASURED (no rendered-frame grids supplied) — fail-closed penalty, same as absent rapid-stack read in v3; layout arithmetic is not a pixel pass',
    });
    missingSignals.push('pixel geometry (no rendered-frame grids supplied — unmeasured)');
  } else {
    const failing = pixelGeometry.filter((g) => g.verdict === 'fail').length;
    const unmeasured = pixelGeometry.filter((g) => g.verdict === 'unmeasured').length;
    const failShare = failing / pixelGeometry.length;
    adjustments.push({
      signal: 'pixel_geometry',
      dimension: 'soundOff',
      delta: failing ? -Math.round(0.5 * failShare * 100) / 100 : 0,
      reason:
        `pixel geometry measured on ${pixelGeometry.length} frame(s): ${failing} fail (no text-zone evidence), ${unmeasured} unmeasured; ` +
        pixelGeometry.map((g) => g.disclosure).join(' | '),
    });
    if (unmeasured) {
      missingSignals.push(
        `pixel geometry unmeasured on ${unmeasured}/${pixelGeometry.length} supplied frame(s)`
      );
    }
  }

  // Luminance jumps at cuts (measured night only).
  if (nightFullyMeasured && night.luminanceJumps.length) {
    adjustments.push({
      signal: 'night_luminance_jumps',
      dimension: 'night',
      delta: -Math.min(0.6, 0.2 * night.luminanceJumps.length),
      reason: night.issues.filter((i) => i.includes('luminance jump')).join('; '),
    });
  }

  for (const adj of adjustments) {
    const current = score.dimensions[adj.dimension];
    if (current !== null && adj.delta !== 0) {
      score.dimensions[adj.dimension] = clampScore(current + adj.delta);
    }
  }
  if (!nightFullyMeasured) {
    score.dimensions.night = null;
    score.evidence.night =
      `UNMEASURED: ${night.disclosure} Sampled run records carry no bright/luminance ` +
      'signal and no full-coverage frame samples were supplied; night is not scored ' +
      'and not assumed dark. Core-excluding-night is the readable number for this cell.';
  } else {
    score.evidence.night =
      `measured glare share ${night.brightShare} from rendered frames (${night.disclosure}); ` +
      adjustments
        .filter((a) => a.dimension === 'night')
        .map((a) => `[batch23 ${a.signal} ${a.delta.toFixed(2)}: ${a.reason}]`)
        .join(' ');
  }
  score.evidence.soundOff +=
    ' ' +
    adjustments
      .filter((a) => a.dimension === 'soundOff')
      .map((a) => `[batch23 ${a.signal} ${a.delta.toFixed(2)}: ${a.reason}]`)
      .join(' ');

  const measuredDims = PANEL_DIMENSIONS.map((dim) => score.dimensions[dim]);
  score.overall = measuredDims.some((v) => v === null)
    ? null
    : round1(measuredDims.reduce((s: number, v) => s + (v as number), 0) / measuredDims.length);
  const coreDims = PANEL_DIMENSIONS.filter((dim) => dim !== 'night').map(
    (dim) => score.dimensions[dim]
  );
  score.coreExcludingNight = coreDims.some((v) => v === null)
    ? null
    : round1(coreDims.reduce((s: number, v) => s + (v as number), 0) / coreDims.length);

  return {
    cellId: fixture.cellId,
    provenance: fixture.provenance,
    niche: fixture.niche,
    format: fixture.format,
    topic: fixture.topic,
    voiceMode: fixture.voiceMode,
    missingSignals,
    auditInputs: inputs,
    score,
    night,
    pixelGeometry,
    adjustments,
  };
}

/**
 * Sample + score a panel from real run records. Deterministic
 * (sampler rules); empty cells and rejections are carried through,
 * never substituted or hidden. `framesByRunId` optionally supplies
 * rendered-frame inputs per run for night/pixel measurement.
 */
export function runSampledPanel(
  runs: readonly ReelRun[],
  specs: readonly CellSamplingSpec[],
  opts: { framesByRunId?: Readonly<Record<string, readonly SceneFrameInput[]>> } = {}
): SampledPanelReport {
  if (!Array.isArray(runs) || runs.length > 500
    || !Array.isArray(specs) || specs.length < 1 || specs.length > 64
    || specs.some((spec) => !isRecB68(spec) || !idOkB68(spec.cellId))
    || new Set(specs.map((spec) => spec.cellId)).size !== specs.length) {
    const stats = summarisePanelScores([]);
    return {
      kind: 'sampled_dry_proxy', isLive: false, label: SAMPLED_PANEL_LABEL,
      requestedCells: Array.isArray(specs) ? Math.min(specs.length, 64) : 0,
      cells: [],
      emptyCellIds: Array.isArray(specs)
        ? specs.filter((spec) => isRecB68(spec) && idOkB68(spec.cellId))
          .map((spec) => spec.cellId).slice(0, 64)
        : [],
      rejections: [], stats, coreExcludingNightAverage: null,
      disclosure: 'Sampled panel unmeasured: runs/specs corrupt, duplicated or oversize (values withheld); '
        + 'no sampled average quoted and nothing blended with authored.',
    };
  }
  const safeOpts = isRecB68(opts) ? opts : {};
  const framesByRunId = isRecB68(safeOpts.framesByRunId)
    ? safeOpts.framesByRunId : undefined;
  const sampling = samplePanelFixtures(runs, specs);
  const cells = sampling.fixtures.map((fixture) =>
    scoreSampledFixture(fixture, {
      frames: framesByRunId?.[fixture.provenance.runId],
    })
  );
  const stats = summarisePanelScores(
    cells.map((c) => ({
      cellId: c.cellId,
      overall: c.score.overall,
      dimensions: c.score.dimensions,
    }))
  );
  return {
    kind: 'sampled_dry_proxy',
    isLive: false,
    label: SAMPLED_PANEL_LABEL,
    requestedCells: specs.length,
    cells,
    emptyCellIds: sampling.emptyCellIds,
    rejections: sampling.rejections,
    stats,
    coreExcludingNightAverage: mean(
      cells
        .map((c) => c.score.coreExcludingNight)
        .filter((v): v is number => v !== null)
    ),
    disclosure:
      `${sampling.disclosure} Scored ${cells.length} sampled cell(s) through dry proxy v4; ` +
      `${stats.completeCells} complete (overall measured — requires full-coverage frame luminance for night), ` +
      `incomplete: ${stats.incompleteCellIds.join(', ') || 'none'}. ` +
      'Sampled average is reported separately from authored and never blended.',
  };
}

export interface AuthoredVsSampledReport {
  authored: DryPanelReport;
  sampled: SampledPanelReport;
  /** No blended average exists by design; this says why, in words. */
  disclosure: string;
}

export function runAuthoredVsSampledPanel(
  runs: readonly ReelRun[],
  specs: readonly CellSamplingSpec[],
  opts: { framesByRunId?: Readonly<Record<string, readonly SceneFrameInput[]>> } = {}
): AuthoredVsSampledReport {
  return {
    authored: runDryPanel(),
    sampled: runSampledPanel(runs, specs, opts),
    disclosure:
      'Authored (invented fixtures) and sampled (real run records) dry averages are ' +
      'reported separately with cell counts and are NEVER blended into one number: ' +
      'pooling would hide the authored-vs-real gap. Neither is a live critique score.',
  };
}

const fmt = (v: number | null) => (v === null ? '  n/a' : v.toFixed(1).padStart(5));

function panelSideOkB68(side: unknown, kind: string): boolean {
  if (!isRecB68(side) || side.kind !== kind || side.isLive !== false) return false;
  if (!Array.isArray(side.cells) || side.cells.length > 64) return false;
  if (!isRecB68(side.stats) || !scoreOkB68(side.stats.average)
    || !scoreOkB68(side.coreExcludingNightAverage)) return false;
  const stats = side.stats;
  if (!Number.isInteger(stats.completeCells)
    || (stats.completeCells as number) < 0
    || (stats.completeCells as number) > side.cells.length) return false;
  if (!isRecB68(stats.worstQuartile) || !scoreOkB68(stats.worstQuartile.average)
    || !Array.isArray(stats.worstQuartile.cellIds)
    || stats.worstQuartile.cellIds.length > 64
    || stats.worstQuartile.cellIds.some((id) => !idOkB68(id))) return false;
  const cellIds = new Set<string>();
  const overalls: number[] = [];
  for (const cell of side.cells) {
    if (!isRecB68(cell) || !idOkB68(cell.cellId) || cellIds.has(cell.cellId)) return false;
    cellIds.add(cell.cellId);
    const score = cell.score as Record<string, unknown>;
    if (!isRecB68(score) || !isRecB68(score.dimensions)
      || !scoreOkB68(score.overall)
      || !scoreOkB68(score.coreExcludingNight)) return false;
    const dimensions = score.dimensions as Record<string, unknown>;
    for (const dim of PANEL_DIMENSIONS) {
      if (!scoreOkB68(dimensions[dim])) return false;
    }
    // Overall is the dimension mean, null when any dimension is null.
    const dims = PANEL_DIMENSIONS.map((dim) => dimensions[dim] as number | null);
    if (dims.some((v) => v === null)) {
      if (score.overall !== null) return false;
    } else {
      const meanDims = dims.reduce((sum: number, v) => sum + (v as number), 0) / dims.length;
      if (score.overall === null
        || Math.abs((score.overall as number) - meanDims) > 0.11) return false;
      overalls.push(score.overall as number);
    }
  }
  // Quoted average must be the mean of the complete cells it counts.
  if (stats.completeCells !== overalls.length) return false;
  if (overalls.length === 0) {
    return stats.average === null && stats.worstQuartile.average === null;
  }
  const meanOverall = overalls.reduce((sum, v) => sum + v, 0) / overalls.length;
  if (typeof stats.average !== 'number'
    || Math.abs(stats.average - meanOverall) > 0.11) return false;
  const worstCount = Math.max(1, Math.ceil(overalls.length / 4));
  const worstMean = [...overalls].sort((a, b) => a - b)
    .slice(0, worstCount).reduce((sum, v) => sum + v, 0) / worstCount;
  return stats.worstQuartile.count === worstCount
    && stats.worstQuartile.cellIds.length === worstCount
    && typeof stats.worstQuartile.average === 'number'
    && Math.abs(stats.worstQuartile.average - worstMean) <= 0.11;
}

function authoredVsSampledOkB68(report: unknown): report is AuthoredVsSampledReport {
  if (!isRecB68(report) || !cleanTextB68(report.disclosure, 2000)) return false;
  if (!panelSideOkB68(report.authored, 'dry_proxy')) return false;
  const authored = report.authored as Record<string, unknown>;
  // Version token (e.g. dry-proxy-v4-2026-12-14-batch26): slug-shaped,
  // never a bare digit run — separator folding would false-positive it.
  if (typeof authored.dryScoringVersion !== 'string'
    || !/^[A-Za-z][A-Za-z0-9._-]{0,119}$/.test(authored.dryScoringVersion)) return false;
  if (!panelSideOkB68(report.sampled, 'sampled_dry_proxy')) return false;
  const sampled = report.sampled as Record<string, unknown>;
  if (!cleanTextB68(sampled.label, 2000) || !cleanTextB68(sampled.disclosure, 5000)) return false;
  if (!Number.isInteger(sampled.requestedCells)
    || (sampled.requestedCells as number) < 0
    || (sampled.requestedCells as number) > 64) return false;
  if (!Array.isArray(sampled.emptyCellIds) || sampled.emptyCellIds.length > 64
    || sampled.emptyCellIds.some((id) => !idOkB68(id))) return false;
  if (!Array.isArray(sampled.rejections) || sampled.rejections.length > 500) return false;
  for (const rejection of sampled.rejections) {
    if (!isRecB68(rejection) || !Array.isArray(rejection.missingSignals)
      || rejection.missingSignals.length > 100
      || rejection.missingSignals.some(
        (signal) => typeof signal !== 'string' || unsafeTextB68(signal, 1000))) return false;
  }
  for (const cell of sampled.cells as Array<Record<string, unknown>>) {
    if (!isRecB68(cell.provenance) || !idOkB68(cell.provenance.runId)
      || typeof cell.provenance.runCreatedAt !== 'string'
      || cell.provenance.runCreatedAt.length > 40
      || unsafeTextB68(cell.provenance.runCreatedAt, 40)
      || !cleanTextB68(cell.provenance.approvalStatus, 120)) return false;
    if (!isRecB68(cell.night)
      || !['pass', 'fail', 'unmeasured'].includes(cell.night.verdict as string)
      || typeof cell.night.disclosure !== 'string'
      || unsafeTextB68(cell.night.disclosure, 2000)) return false;
    if (!Array.isArray(cell.pixelGeometry) || cell.pixelGeometry.length > 500
      || cell.pixelGeometry.some((g) => !isRecB68(g)
        || !['pass', 'fail', 'unmeasured'].includes(g.verdict as string))) return false;
    if (!Array.isArray(cell.missingSignals) || cell.missingSignals.length > 100
      || cell.missingSignals.some(
        (signal) => typeof signal !== 'string' || unsafeTextB68(signal, 1000))) return false;
  }
  return true;
}

export function formatAuthoredVsSampledReport(
  report: AuthoredVsSampledReport
): string {
  if (!authoredVsSampledOkB68(report)) {
    return 'Authored-vs-sampled report withheld — corrupt or forged report (values withheld); '
      + 'no average quoted. Authored and sampled dry populations are reported '
      + 'separately with cell counts, or not at all, and are never blended.';
  }
  const { authored, sampled } = report;
  const lines: string[] = [];
  lines.push(report.disclosure);
  lines.push('');
  lines.push(
    `AUTHORED dry panel (${authored.dryScoringVersion}): average ${authored.stats.average ?? 'n/a'} / 10 ` +
      `over ${authored.stats.completeCells}/${authored.cells.length} complete cells; ` +
      `core ex-night ${authored.coreExcludingNightAverage ?? 'n/a'}; ` +
      `worst quartile ${authored.stats.worstQuartile.average ?? 'n/a'} (${authored.stats.worstQuartile.cellIds.join(', ') || 'none'})`
  );
  for (const cell of authored.cells) {
    const d = cell.score.dimensions;
    lines.push(
      `  authored ${cell.cellId.padEnd(17)} hook ${fmt(d.hook)} voice ${fmt(d.voice)} orig ${fmt(d.originality)} sound ${fmt(d.sound)} s-off ${fmt(d.soundOff)} night ${fmt(d.night)} | overall ${fmt(cell.score.overall)}`
    );
  }
  lines.push('');
  lines.push(sampled.label);
  lines.push(
    `SAMPLED dry panel: average ${sampled.stats.average ?? 'n/a (no complete sampled cells)'} / 10 ` +
      `over ${sampled.stats.completeCells} complete of ${sampled.cells.length} scored sampled cell(s) ` +
      `(${sampled.requestedCells} requested); core ex-night ${sampled.coreExcludingNightAverage ?? 'n/a'} ` +
      `over ${sampled.cells.filter((c) => c.score.coreExcludingNight !== null).length} cell(s); ` +
      `worst quartile ${sampled.stats.worstQuartile.average ?? 'n/a'}`
  );
  lines.push(
    `  empty cells (no eligible run, not substituted): ${sampled.emptyCellIds.join(', ') || 'none'}; ` +
      `rejections: ${sampled.rejections.length}`
  );
  for (const cell of sampled.cells) {
    const d = cell.score.dimensions;
    lines.push(
      `  sampled ${cell.cellId.padEnd(17)} hook ${fmt(d.hook)} voice ${fmt(d.voice)} orig ${fmt(d.originality)} sound ${fmt(d.sound)} s-off ${fmt(d.soundOff)} night ${fmt(d.night)} | overall ${fmt(cell.score.overall)} core ${fmt(cell.score.coreExcludingNight)}`
    );
    lines.push(
      `    provenance: run ${cell.provenance.runId} (${cell.provenance.runCreatedAt}, ${cell.provenance.approvalStatus}); ` +
        `night ${cell.night.verdict} (${cell.night.disclosure}); ` +
        `pixel geometry ${cell.pixelGeometry.length ? cell.pixelGeometry.map((g) => g.verdict).join('/') : 'unmeasured (no frame grids)'}`
    );
    lines.push(`    missing signals: ${cell.missingSignals.join('; ') || 'none'}`);
  }
  // Rejection reasons aggregated: the census of why real runs cannot
  // be sampled yet is itself the finding, named not buried.
  const reasonCounts = new Map<string, number>();
  for (const rejection of sampled.rejections) {
    for (const signal of rejection.missingSignals) {
      const key = signal.split(' (')[0];
      reasonCounts.set(key, (reasonCounts.get(key) ?? 0) + 1);
    }
  }
  if (reasonCounts.size) {
    lines.push('  rejection missing-signal census (run x signal):');
    for (const [signal, count] of [...reasonCounts.entries()].sort((a, b) => b[1] - a[1])) {
      lines.push(`    ${signal}: ${count}`);
    }
  }
  lines.push('');
  lines.push(sampled.disclosure);
  return lines.join('\n');
}
