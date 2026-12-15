/**
 * Panel fixture sampler from real run records (batch 22B).
 *
 * Gap (batch-20 problem hunt #1, ranked for batch 21/22): dry-panel
 * fixtures are hand-written clean-ish scripts. Real runs pass
 * through repair loops, suffer provider truncation, STT drift and
 * sourcing failure — none of which authored fixtures exhibit, so
 * dry scores flatter real-run failure modes. Fix named there:
 * fixtures sampled from real run records (incl. failures), not
 * authored.
 *
 * Design (binding honesty rules):
 * - Every sampled field carries provenance: which run, which field,
 *   recorded when. Nothing is invented to fill a panel slot.
 * - Fail-closed on missing signals: a run without persisted
 *   buyerDetail, without niche/format/topic supplied by the caller
 *   (run records do not store niche — workspace does), without a
 *   voice path, or with empty scenes is REJECTED as a fixture with
 *   named missing signals, never patched with defaults.
 * - Signals run records genuinely do not carry stay missing:
 *   brightVisual/luminance (no frame samples in the record) is
 *   null = night unmeasured; stock licence comes from the batch-22
 *   stockLicencePicks snapshot when present, else unrecorded.
 * - Buyer detail is the run's own persisted detail (batch 20B),
 *   labelled as sampled-from-run, NEVER relabelled TEST-SUPPLIED
 *   and never mixed with invented fixture detail. Sampled fixtures
 *   are for measurement only and must not ship in a buyer reel.
 * - Batch 26E: script-audit record presence, declared rapid-list
 *   point count and mode-origin absence are carried as provenance.
 *   The persisted scriptAudit summary is never trusted for scoring
 *   (the gate recomputes from scenes, as at approval); absence is
 *   unrecorded, never read as passed. Run records carry no
 *   mode-origin field, so reference/template/clip availability is
 *   disclosed absent, never invented.
 * - Failures are sampleable: blocked/rejected runs are eligible
 *   (that is the point); approval status is carried in provenance.
 * - Sampling is deterministic: caller supplies runs + cell specs;
 *   selection is newest-first per cell spec with explicit run-id
 *   pinning supported. No randomness, no silent substitution: a
 *   cell with no eligible run reports empty, it does not borrow
 *   another niche's run.
 * - Batch 30 owner fix (batch29 specced defect): corrupt run records
 *   are rejected, never sampled — non-finite/non-positive scene
 *   durations, visionRelevance outside 0..1 (it previously read
 *   premise_verified at >1), fractional/Infinity/non-positive
 *   declaredPointCount, duplicate scene numbers, duplicate licence-
 *   pick scenes, malformed scriptAudit, and duplicate cell/run ids
 *   (ambiguous identity: neither copy is sampled for a duplicated
 *   run id; a duplicated cell id reports empty). Corruption is named
 *   in the rejection, never clamped or substituted.
 * - Batch 60 owner fix (batch59 hunt #3): sensitive / guarantee /
 *   injection / clearance text in any field that would be copied
 *   verbatim into a fixture (hook, buyerDetail, topic, niche,
 *   format, cell/run ids, scene text, licence label, provenance
 *   status) rejects the run instead of sampling it; rejections
 *   withhold the offending value (no echo, incl. forged non-string
 *   numerics and duplicate ids); null/non-object runs and specs in
 *   samplePanelFixtures degrade to named rejections / empty cells,
 *   never throw.
 */
import type { PanelVisualKind, PanelVoiceMode } from './averagePanel';
import { hasUnsafeClaimText, stripInvisibleControls } from './proofCard';
import { auditStockLicencePicks, sanitizeStockLicencePicks } from './stockLicenceRecord';
import type { ReelRun, ReelScene } from '../types/studio';

/** Sensitive/guarantee/injection/clearance or invisible-split text. */
const unsafeText = (v: unknown): boolean =>
  typeof v === 'string' && v.length > 0 &&
  (hasUnsafeClaimText(v) || stripInvisibleControls(v) !== v);
/** Non-empty, bounded, safe text — the only text sampled verbatim. */
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !unsafeText(v);
/** Id safe to name in a rejection/disclosure; otherwise withheld. */
const safeId = (v: unknown): string => (cleanText(v, 200) ? v : '(withheld id)');
const withheld = (field: string): string =>
  `${field} carries sensitive/guarantee/injection/clearance text or is overlong (withheld without echo; never sampled verbatim)`;

export interface SampledSceneFixture {
  voiceoverLine: string;
  onScreenCaption: string;
  visualDescription: string;
  visualKind: PanelVisualKind;
  /** Null = no luminance/bright signal in the run record (night unmeasured). */
  brightVisual: boolean | null;
  soundCue: string;
  durationSec: number;
  /** Licence from the run's stockLicencePicks snapshot; null = unrecorded. */
  stockLicence: string | null;
}

export interface SampledPanelFixture {
  cellId: string;
  niche: string;
  format: string;
  topic: string;
  hook: string;
  voiceMode: PanelVoiceMode;
  hasBgm: boolean;
  sfxPlanned: boolean;
  /** Persisted batch-23 scriptAudit summary present on the run. */
  scriptAuditRecorded: boolean;
  /** Agency blocked-reason count on the persisted summary; null absent. */
  scriptAuditBlockedCount: number | null;
  /** Declared rapid-list point count from the run config; null absent. */
  declaredPointCount: number | null;
  scenes: SampledSceneFixture[];
  /** The run's own persisted buyer detail; provenance-labelled. */
  buyerDetail: string;
  provenance: {
    source: 'sampled_from_run_record';
    runId: string;
    runCreatedAt: string;
    approvalStatus: string;
    decision: string;
    /** Field-by-field origin, for audit. */
    fieldOrigins: Record<string, string>;
    missingSignals: string[];
    disclosure: string;
  };
}

export interface FixtureSamplingRejection {
  runId: string;
  missingSignals: string[];
  disclosure: string;
}

export interface CellSamplingSpec {
  cellId: string;
  niche: string;
  format: string;
  topic: string;
  /** Pin an exact run; absent = newest eligible run supplied. */
  runId?: string;
}

function visualKindOf(scene: ReelScene): PanelVisualKind {
  if (scene.creatorPlaceholder) return 'placeholder';
  if (scene.visualSourceType === 'creator_original' || scene.fallbackRung === 'creator') {
    return 'creator';
  }
  if (scene.visualSourceType === 'proof_card' || scene.fallbackRung === 'proof_card') {
    return 'proof_card';
  }
  if (scene.visualSourceType === 'text_card' || scene.fallbackRung === 'text_card') {
    return 'text_card';
  }
  if (scene.visualSourceType === 'third_party_reference') return 'meme_unknown_licence';
  if (scene.fallbackRung === 'premise_youtube' || scene.fallbackRung === 'youtube') {
    // Vision relevance is the verified/partial discriminator the
    // panel uses (B13 partial floor 0.65); absent = partial
    // (fail-closed, never upgraded to verified).
    return typeof scene.visionRelevance === 'number' &&
      Number.isFinite(scene.visionRelevance) &&
      scene.visionRelevance >= 0.65 && scene.visionRelevance <= 1
      ? 'premise_verified'
      : 'premise_partial';
  }
  return 'stock';
}

function voiceModeOf(run: ReelRun): PanelVoiceMode | null {
  if (run.audioVoicePath === 'human_take' || run.guidedTake) return 'human_take';
  if (
    run.audioVoicePath === 'gemini_tts' ||
    run.audioVoicePath === 'edge_tts' ||
    run.audioVoicePath === 'elevenlabs_paid'
  ) {
    return 'tts';
  }
  return null; // text_led / absent: panel voice dimension unmeasured
}

/**
 * Sample one fixture from one run record under a cell spec.
 * Returns the fixture, or a rejection naming every missing signal.
 */
export function sampleFixtureFromRun(
  run: ReelRun,
  spec: CellSamplingSpec
): { fixture: SampledPanelFixture } | { rejection: FixtureSamplingRejection } {
  if (!run || typeof run !== 'object' || Array.isArray(run) ||
      !spec || typeof spec !== 'object' || Array.isArray(spec)) {
    return {
      rejection: {
        runId: '(no run id)',
        missingSignals: ['run record / cell spec is not an object (corrupt input)'],
        disclosure: 'run rejected as panel fixture, fail-closed: corrupt run record / cell spec',
      },
    };
  }
  const missing: string[] = [];
  if (typeof spec?.niche !== 'string' || !spec.niche.trim()) missing.push('niche (run records do not store niche; caller must supply workspace niche)');
  else if (!cleanText(spec.niche, 300)) missing.push(withheld('niche'));
  if (typeof spec?.format !== 'string' || !spec.format.trim()) missing.push('format (not stored on run record)');
  else if (!cleanText(spec.format, 300)) missing.push(withheld('format'));
  if (typeof spec?.topic !== 'string' || !spec.topic.trim()) missing.push('topic (not stored on run record)');
  else if (!cleanText(spec.topic, 300)) missing.push(withheld('topic'));
  if (typeof run?.hook !== 'string' || !run.hook.trim()) missing.push('hook (empty on run record)');
  else if (!cleanText(run.hook, 1000)) missing.push(withheld('hook'));
  if (typeof run?.buyerDetail !== 'string' || !run.buyerDetail.trim()) {
    missing.push(
      'buyerDetail (not persisted on this run — pre-batch-20 record or none supplied; never invented)'
    );
  } else if (!cleanText(run.buyerDetail, 4000)) missing.push(withheld('buyerDetail'));
  if (!Array.isArray(run?.scenes) || !run.scenes.length) missing.push('scenes (run has no scenes)');
  else if (run.scenes.length > 200) missing.push('scenes (overlong scene list — corrupt run record; never sampled unbounded)');
  const voiceMode = voiceModeOf(run);
  if (!voiceMode) {
    // audioVoicePath value withheld: a forged path could carry
    // sensitive text and must not echo into the rejection.
    missing.push('voiceMode (audioVoicePath absent or does not map to human_take/tts)');
  }
  if (typeof spec.cellId !== 'string' || !spec.cellId.trim()) missing.push('cellId (empty — fixture identity unrecorded)');
  else if (!cleanText(spec.cellId, 200)) missing.push(withheld('cellId'));
  if (spec.runId != null && !cleanText(spec.runId, 200)) missing.push(withheld('spec runId pin'));
  if (typeof run.id !== 'string' || !run.id.trim()) missing.push('run id (empty — provenance untraceable)');
  else if (!cleanText(run.id, 200)) missing.push(withheld('run id'));
  if (typeof run.createdAt !== 'string' || !run.createdAt.trim()) missing.push('run createdAt (empty — provenance undated)');
  else if (!cleanText(run.createdAt, 60)) missing.push(withheld('run createdAt'));
  if (!cleanText(run.approvalStatus, 100)) missing.push(withheld('approvalStatus (provenance)'));
  if (!cleanText(run.decision, 100)) missing.push(withheld('decision (provenance)'));
  const sceneNumbers = new Set<number>();
  for (const scene of Array.isArray(run.scenes) ? run.scenes : []) {
    // Label only from a validated scene number: a forged
    // sceneNumber could carry sensitive text into the rejection.
    const label = Number.isInteger(scene?.sceneNumber) && scene.sceneNumber > 0
      ? `scene ${scene.sceneNumber}` : 'scene (number withheld)';
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) {
      missing.push(`${label}: scene record is not an object (corrupt run record)`);
      continue;
    }
    if (!Number.isInteger(scene?.sceneNumber) || scene.sceneNumber <= 0) {
      missing.push(`${label}: scene number is not a positive integer (corrupt run record)`);
    } else if (sceneNumbers.has(scene.sceneNumber)) {
      missing.push(`${label}: duplicate scene number (corrupt run record; licence/duration identity ambiguous)`);
    } else sceneNumbers.add(scene.sceneNumber);
    if (typeof scene?.durationSec !== 'number' || !Number.isFinite(scene.durationSec) ||
        scene.durationSec <= 0 || scene.durationSec > 600) {
      missing.push(`${label}: durationSec is not finite/positive/bounded (corrupt run record; value withheld, never clamped)`);
    }
    if (scene?.visionRelevance != null &&
        (typeof scene.visionRelevance !== 'number' || !Number.isFinite(scene.visionRelevance) ||
         scene.visionRelevance < 0 || scene.visionRelevance > 1)) {
      missing.push(`${label}: visionRelevance is outside 0..1 (corrupt run record; value withheld, must not read premise_verified)`);
    }
    for (const field of ['voiceoverLine', 'onScreenCaption', 'visualDescription', 'soundCue'] as const) {
      if (scene?.[field] != null && typeof scene[field] !== 'string') {
        missing.push(`${label}: ${field} is not a string (corrupt run record)`);
      } else if (typeof scene?.[field] === 'string' && scene[field].length > 4000) {
        missing.push(`${label}: ${withheld(field)}`);
      } else if (unsafeText(scene?.[field])) {
        missing.push(`${label}: ${withheld(field)}`);
      }
    }
  }
  const rawPointCount = run.rapidList?.config?.pointCount;
  if (rawPointCount != null &&
      (typeof rawPointCount !== 'number' || !Number.isInteger(rawPointCount) || rawPointCount <= 0)) {
    missing.push('declaredPointCount is not a positive integer (corrupt run record; value withheld, fractional/Infinity counts are never rounded)');
  }
  if (run.scriptAudit != null &&
      !Array.isArray((run.scriptAudit as { gate?: { blockedReasons?: unknown } }).gate?.blockedReasons)) {
    missing.push('scriptAudit record malformed (gate.blockedReasons is not an array; corrupt run record)');
  }
  if (run.stockLicencePicks != null && !Array.isArray(run.stockLicencePicks)) {
    missing.push('stockLicencePicks is not an array (corrupt run record)');
  }
  if (Array.isArray(run.stockLicencePicks)) {
    const pickScenes = new Set<number>();
    for (const pick of run.stockLicencePicks) {
      if (pickScenes.has(pick?.sceneNumber)) {
        const at = Number.isInteger(pick?.sceneNumber)
          ? `scene ${pick.sceneNumber}` : 'a scene (number withheld)';
        missing.push(`stockLicencePicks: duplicate pick for ${at} (licence identity ambiguous)`);
      }
      pickScenes.add(pick?.sceneNumber);
      // Licence label is copied verbatim into the fixture: a
      // sensitive/guarantee/clearance label rejects the run; it is
      // never sampled and never echoed (licence honesty).
      if (unsafeText(pick?.licence)) missing.push(withheld('stock licence label'));
    }
  }
  const emptyScenes = (Array.isArray(run.scenes) ? run.scenes : []).filter(
    (s) => !(typeof s?.voiceoverLine === 'string' && s.voiceoverLine.trim()) &&
           !(typeof s?.onScreenCaption === 'string' && s.onScreenCaption.trim())
  );
  if (run.scenes?.length && emptyScenes.length === run.scenes.length) {
    missing.push('scene text (every scene has empty voiceover and caption)');
  }
  if (missing.length) {
    return {
      rejection: {
        runId: safeId(run?.id),
        missingSignals: missing,
        disclosure: `run ${safeId(run?.id)} rejected as panel fixture, fail-closed: missing/corrupt ${missing.join('; ')}`,
      },
    };
  }

  // Sanitise before mapping by scene (batch40): duplicate picks
  // already rejected above on the raw record; here overlong labels
  // reject as unknown instead of carrying a truncated/permissive
  // head into the fixture, and flags recompute from the label.
  const licencePicks = run.stockLicencePicks
    ? sanitizeStockLicencePicks(run.stockLicencePicks)
    : undefined;
  const licenceAudit = auditStockLicencePicks({
    scenes: run.scenes,
    picks: licencePicks,
  });
  const licenceByScene = new Map(
    (licencePicks ?? []).map((p) => [p.sceneNumber, p.licence])
  );
  const missingSignals: string[] = [
    'brightVisual/luminance (no frame luminance samples in run record — night unmeasured for sampled fixture)',
  ];
  if (!licenceAudit.recorded && licenceAudit.unrecordedScenes.length) {
    missingSignals.push(
      `stock licence snapshot (run predates batch-22 recording; scenes ${licenceAudit.unrecordedScenes.join(', ')} licence-unrecorded)`
    );
  }
  const sfxPlanned = (run.brain?.plan?.soundPlan?.sfxArc?.length ?? 0) > 0;
  const scriptAuditRecorded = Boolean(run.scriptAudit);
  if (!scriptAuditRecorded) {
    missingSignals.push(
      'scriptAudit record (run predates batch-23 recording; gate recomputed from scenes in scoring, persisted summary absent — never read as passed)'
    );
  }
  missingSignals.push(
    'mode origin (run records carry no reference/template/clip origin field — mode availability disclosed absent, never invented)'
  );
  const declaredPointCount =
    typeof rawPointCount === 'number' && Number.isInteger(rawPointCount) && rawPointCount > 0
      ? rawPointCount
      : null;

  const fixture: SampledPanelFixture = {
    cellId: spec.cellId,
    niche: spec.niche,
    format: spec.format,
    topic: spec.topic,
    hook: run.hook,
    voiceMode: voiceMode!,
    hasBgm: Boolean(run.musicTrack),
    sfxPlanned,
    scriptAuditRecorded,
    scriptAuditBlockedCount: run.scriptAudit
      ? run.scriptAudit.gate.blockedReasons.length
      : null,
    declaredPointCount,
    buyerDetail: run.buyerDetail!.trim(),
    scenes: run.scenes.map((scene) => ({
      voiceoverLine: scene.voiceoverLine ?? '',
      onScreenCaption: scene.onScreenCaption ?? '',
      visualDescription: scene.visualDescription ?? '',
      visualKind: visualKindOf(scene),
      brightVisual: null,
      soundCue: scene.soundCue ?? '',
      durationSec: scene.durationSec,
      stockLicence: licenceByScene.get(scene.sceneNumber) ?? null,
    })),
    provenance: {
      source: 'sampled_from_run_record',
      runId: run.id,
      runCreatedAt: run.createdAt,
      approvalStatus: run.approvalStatus,
      decision: run.decision,
      fieldOrigins: {
        hook: 'run.hook',
        scenes: 'run.scenes (voiceover/caption/visual/duration verbatim)',
        buyerDetail: 'run.buyerDetail (batch-20 persisted sendable detail)',
        // Path named only when it is a known voice path; a forged
        // path beside guidedTake is withheld, never echoed.
        voiceMode: ['human_take', 'gemini_tts', 'edge_tts', 'elevenlabs_paid']
          .includes(run.audioVoicePath ?? '')
          ? `run.audioVoicePath=${run.audioVoicePath}`
          : 'run.guidedTake (audioVoicePath absent or withheld)',
        hasBgm: 'run.musicTrack presence',
        sfxPlanned: 'run.brain.plan.soundPlan.sfxArc (plan text only)',
        nicheFormatTopic: 'caller-supplied cell spec (not stored on run)',
        stockLicence: licenceAudit.recorded
          ? 'run.stockLicencePicks snapshot (batch 22)'
          : 'unrecorded (no snapshot on run)',
        scriptAudit: scriptAuditRecorded
          ? 'run.scriptAudit persisted summary (batch 23; display evidence only, gate recomputed in scoring)'
          : 'absent (pre-batch-23 run; gate recomputed from scenes)',
        declaredPointCount:
          declaredPointCount !== null
            ? 'run.rapidList.config.pointCount (declared structural count)'
            : 'absent (no rapidList config on run; numbered figures untraced unless format declares)',
        modeOrigin: 'absent (no mode-origin field on run record)',
      },
      missingSignals,
      disclosure:
        `fixture sampled from real run ${run.id} (${run.createdAt}, ${run.approvalStatus}); ` +
        'buyer detail is that run\'s own persisted detail, measurement only, never ships in a buyer reel; ' +
        `missing signals disclosed: ${missingSignals.join('; ')}`,
    },
  };
  return { fixture };
}

export interface PanelSamplingResult {
  fixtures: SampledPanelFixture[];
  /** Cells with no eligible run — reported empty, never substituted. */
  emptyCellIds: string[];
  rejections: FixtureSamplingRejection[];
  disclosure: string;
}

/**
 * Sample a panel: one fixture per cell spec from the supplied run
 * records. Deterministic newest-first; a run is used at most once;
 * pinned runIds are honoured exactly (missing pin = empty cell).
 */
export function samplePanelFixtures(
  runs: readonly ReelRun[],
  specs: readonly CellSamplingSpec[]
): PanelSamplingResult {
  const runList = Array.isArray(runs) ? runs : [];
  const specList = Array.isArray(specs) ? specs : [];
  const runIdCounts = new Map<string, number>();
  for (const r of runList) {
    if (typeof r?.id === 'string' && r.id.trim()) runIdCounts.set(r.id, (runIdCounts.get(r.id) ?? 0) + 1);
  }
  const duplicateRunIds = new Set(
    [...runIdCounts.entries()].filter(([, n]) => n > 1).map(([id]) => id)
  );
  const byNewest = runList
    .filter((r) => !(typeof r?.id === 'string' && duplicateRunIds.has(r.id)))
    .sort((a, b) => String(b?.createdAt ?? '').localeCompare(String(a?.createdAt ?? '')));
  const used = new Set<string>();
  const seenCellIds = new Set<string>();
  const fixtures: SampledPanelFixture[] = [];
  const emptyCellIds: string[] = [];
  const rejections: FixtureSamplingRejection[] = [];
  for (const id of duplicateRunIds) {
    rejections.push({
      runId: safeId(id),
      missingSignals: [`duplicate run id "${safeId(id)}" (ambiguous identity; neither copy sampled)`],
      disclosure: `run ${safeId(id)} rejected as panel fixture, fail-closed: duplicate run id, provenance ambiguous`,
    });
  }
  for (const spec of specList) {
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
      rejections.push({
        runId: '(no pinned run)',
        missingSignals: ['cell spec is not an object (corrupt input; cell reported empty, not substituted)'],
        disclosure: 'cell reported empty, fail-closed: corrupt cell spec',
      });
      emptyCellIds.push('(no cell id)');
      continue;
    }
    if (spec.runId != null && !cleanText(spec.runId, 200)) {
      rejections.push({
        runId: '(withheld id)',
        missingSignals: [withheld('spec runId pin')],
        disclosure: `cell ${safeId(spec.cellId)} reported empty, fail-closed: pinned run id withheld`,
      });
      emptyCellIds.push(safeId(spec.cellId));
      continue;
    }
    if (typeof spec?.cellId === 'string' && spec.cellId.trim()) {
      if (seenCellIds.has(spec.cellId)) {
        rejections.push({
          runId: spec.runId ? safeId(spec.runId) : '(no pinned run)',
          missingSignals: [`duplicate cell id "${safeId(spec.cellId)}" (cell identity ambiguous; reported empty, not substituted)`],
          disclosure: `cell ${safeId(spec.cellId)} reported empty, fail-closed: duplicate cell id`,
        });
        emptyCellIds.push(safeId(spec.cellId));
        continue;
      }
      seenCellIds.add(spec.cellId);
    }
    const candidates = spec.runId
      ? byNewest.filter((r) => r?.id === spec.runId)
      : byNewest.filter((r) => !(typeof r?.id === 'string' && used.has(r.id)));
    let placed = false;
    for (const run of candidates) {
      const result = sampleFixtureFromRun(run, spec);
      if ('fixture' in result) {
        fixtures.push(result.fixture);
        used.add(run.id);
        placed = true;
        break;
      }
      rejections.push(result.rejection);
      if (spec.runId) break;
    }
    if (!placed) emptyCellIds.push(safeId(spec.cellId));
  }
  return {
    fixtures,
    emptyCellIds,
    rejections,
    disclosure:
      `sampled ${fixtures.length}/${specList.length} panel fixture(s) from real run records; ` +
      `empty cells (no eligible run, not substituted): ${emptyCellIds.join(', ') || 'none'}; ` +
      `${rejections.length} run(s) rejected fail-closed with named missing signals. ` +
      'Sampled fixtures carry run provenance and unmeasured-night disclosure; they are not authored fixtures and not live scores.',
  };
}
