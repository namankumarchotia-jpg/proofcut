/**
 * Batch 31 lane A wiring seam for the batch-30 guards, now fixed at
 * source (specialists / knowledgeEvidence / judgeRecord /
 * improvementSuggestions / stanceDetector).
 *
 * Already wired by the source fix, no call-site edit needed:
 * - KnowledgeBookPanel reads evidenceForEntry (conflicts/implausible
 *   n now read unmeasured there).
 * - ImproveProofCutPanel reads buildImprovementSuggestions /
 *   parseSuggestionState (deduped counts, corrupt-QA and corrupt-
 *   signal disclosures surface in the existing feed).
 * - StudioView reads describeJudgeChange (blank identity is now
 *   "not comparable", padded identity compares equal).
 * - rapidListFormat stance gate, stanceRepair and scriptCraft read
 *   detectStanceVerdict (negated judgement now vetoed there).
 *
 * Batch 32 piece B: the render lane adopted it — serverRender's
 * renderRunToServerMp4 runs preRenderGateForRun (below, over
 * guardedPreRenderPlan) before any encoding, splices the guarded
 * LUT filter into the filtergraph, and refuses corrupt plans in
 * both modes (agency also refuses unmeasured captions; personal
 * renders with the unmeasured state disclosed, never as a pass).
 * Remaining owed items are in OWED_WIRING. Nothing here approves,
 * publishes or spends; human approval gate stays on, auto-publish
 * OFF. Zero quota.
 */
import {
  strictBeatGridPlan, strictCaptionQc, strictJudgeComparability, strictLutFilter,
  type StrictVerdict,
} from './batch30Options';
import type { CaptionCue } from './specialists';
import type { JudgeIdentity } from './judgeRecord';

export const BATCH31_WIRING_VERSION = 'batch31-wiring-v1-2026-12-14';

export const OWED_WIRING: readonly string[] = [
  'render lane (batch32 done for server render): beat-grid cuts are gated + disclosed but NOT applied to scene boundaries (approved timeline/manifest unchanged) — beat-snapped re-cutting remains owed; desktop/canvas render paths do not run preRenderGateForRun yet',
  'rapidListFormat lane: surface detectStanceVerdict.negatedSignal in the per-point stance read and count negated vetoes in the detector-divergence disclosure (verdict already correct via source)',
  'scriptCraft lane: surface negatedSignal alongside hedged/keywordStuffed in auditVoice line reads (verdict already correct via source)',
  'stanceRepair lane: add a negated-signal rejection reason in validateStanceRewrite for parity with hedged/keywordStuffed reasons (acceptance already fails closed via verdict)',
  'geminiPipeline lane: repair acceptance reads detectVerdictLine (base detector) directly, which still passes negated judgement — switch to detectStanceVerdict or also require !hasNegatedStanceSignal',
];

export interface GuardedPreRenderPlan {
  verdict: StrictVerdict;
  blocks: string[];
  warnings: string[];
  /** Non-null only when every guard passes; a blocked plan exposes
   * no filter/cuts a caller could render by ignoring the verdict. */
  renderable: {
    lutFilter: string;
    lutLabel: string;
    cutsSec: number[];
    shotsSec: number[];
    captionLabel: string;
  } | null;
  /** Per-guard detail (batch 32): lets the render gate tell corrupt
   * (blocks both modes) from unmeasured captions (agency blocks,
   * personal warns disclosed) without re-running the guards. */
  guards: {
    caption: {
      verdict: StrictVerdict;
      label: string;
      /** Error issue codes, e.g. no-cues/empty/bad-timing/overlap. */
      errorCodes: string[];
      blocks: string[];
      warnings: string[];
    };
    beat: { verdict: StrictVerdict; label: string; blocks: string[] };
    lut: { verdict: StrictVerdict; label: string | null; filter: string | null; blocks: string[] };
  };
  disclosure: string;
}

export function guardedPreRenderPlan(input: {
  cues: CaptionCue[];
  captionOpts?: Parameters<typeof strictCaptionQc>[1];
  beat: Parameters<typeof strictBeatGridPlan>[0];
  lutPresetId: string;
  cubePath?: string | null;
}): GuardedPreRenderPlan {
  const caption = strictCaptionQc(input.cues, input.captionOpts);
  const beat = strictBeatGridPlan(input.beat);
  const lut = strictLutFilter(input.lutPresetId, input.cubePath);
  const blocks = [...caption.blocks, ...beat.blocks, ...lut.blocks];
  const pass = blocks.length === 0 && beat.plan !== null && lut.filter !== null;
  return {
    verdict: pass ? 'pass' : 'block',
    blocks,
    warnings: caption.warnings,
    renderable: pass
      ? {
          lutFilter: lut.filter as string,
          lutLabel: lut.label as string,
          cutsSec: beat.plan?.cutsSec ?? [],
          shotsSec: beat.plan?.shotsSec ?? [],
          captionLabel: caption.result?.label ?? '',
        }
      : null,
    guards: {
      caption: {
        verdict: caption.verdict,
        label: caption.result?.label ?? 'Caption QC: unmeasured',
        errorCodes: (caption.result?.issues ?? [])
          .filter((i) => i.severity === 'error')
          .map((i) => i.code),
        blocks: caption.blocks,
        warnings: caption.warnings,
      },
      beat: {
        verdict: beat.verdict,
        label: beat.plan?.label ?? `Beat grid blocked: ${beat.blocks.join('; ')}`,
        blocks: beat.blocks,
      },
      lut: { verdict: lut.verdict, label: lut.label, filter: lut.filter, blocks: lut.blocks },
    },
    disclosure:
      'Pre-render guard: caption QC, beat grid and LUT filter must all pass at source before a render plan exists. Human approval gate applies; auto-publish OFF. Zero quota.',
  };
}

/* ── Batch 32: production pre-render gate over a reel run ──────────
 * Structural run shape (no studio-type import): the server render
 * passes its ReelRun scenes/music/pacing straight in. Inputs are
 * carried raw into guardedPreRenderPlan — corrupt recorded values
 * (NaN scene duration, out-of-range BPM, non-increasing beats,
 * unknown LUT, metacharacter .cube path, caption window outside
 * its scene) block, never clamped/sanitised into a pass. Absent
 * inputs read unmeasured by name: no caption text, no recorded
 * tempo, no chosen look (neutral = no colour shift, disclosed —
 * not a grade claim). Beat cuts are gated/disclosed only; scene
 * boundaries stay as approved. */
export const BATCH32_PRERENDER_VERSION = 'batch32-prerender-v1-2026-12-14';

export interface PreRenderSceneLike {
  durationSec: number;
  onScreenCaption?: string | null;
  voiceoverLine?: string | null;
  captionOffsetSec?: number | null;
  captionDurationSec?: number | null;
}

export interface PreRenderGateResult {
  version: string;
  allowed: boolean;
  /** pass = all guards measured-clean; warn = rendered with named
   * unmeasured/warning states (personal only); block = refused. */
  verdict: 'pass' | 'warn' | 'block';
  mode: 'personal' | 'agency';
  blocks: string[];
  warnings: string[];
  /** Named unmeasured inputs — never read as passes. */
  unmeasured: string[];
  plan: GuardedPreRenderPlan;
  /** Guarded LUT filter to splice (null = neutral/no splice, or
   * blocked). Only non-null when allowed and a look was chosen. */
  lutFilterToApply: string | null;
  lutPresetId: string;
  captionLabel: string;
  beatLabel: string;
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

export function preRenderGateForRun(input: {
  scenes: readonly PreRenderSceneLike[];
  /** Rapid-list runs burn the spoken subtitle, not the headline. */
  rapidList?: boolean;
  music?: { bpm?: number | null; beatTimestampsSec?: number[] | null } | null;
  targetPacingSec?: number | null;
  lutPresetId?: string | null;
  cubePath?: string | null;
  mode?: 'personal' | 'agency';
}): PreRenderGateResult {
  const mode = input.mode ?? 'personal';
  const scenes = Array.isArray(input.scenes) ? input.scenes : [];
  const unmeasured: string[] = [];
  const warnings: string[] = [];

  // Caption cues on the cumulative scene timeline. A recorded
  // caption window is carried raw: offset/duration outside the
  // scene (or non-finite) produces a corrupt cue the guard blocks,
  // instead of the ASS renderer's silent clamp hiding it.
  const cues: CaptionCue[] = [];
  const windowBlocks: string[] = [];
  let cursor = 0;
  scenes.forEach((sc, i) => {
    const dur = sc?.durationSec;
    const text = (input.rapidList ? sc?.voiceoverLine : sc?.onScreenCaption) ?? '';
    const hasWindow = sc?.captionOffsetSec != null || sc?.captionDurationSec != null;
    const offset = sc?.captionOffsetSec ?? 0;
    const capDur = sc?.captionDurationSec ?? (typeof dur === 'number' ? dur - offset : NaN);
    cues.push({
      startSec: cursor + offset,
      endSec: cursor + offset + capDur,
      text: typeof text === 'string' ? text : '',
    });
    if (hasWindow && typeof dur === 'number' && Number.isFinite(dur)) {
      if (!(offset >= 0) || !(capDur > 0) || offset + capDur > dur) {
        windowBlocks.push(
          `Scene ${i + 1}: recorded caption window (offset ${String(sc?.captionOffsetSec)}, duration ${String(sc?.captionDurationSec)}) does not fit its ${dur}s scene — corrupt recorded timing, not clamped into the scene.`,
        );
      }
    }
    cursor += typeof dur === 'number' ? dur : NaN;
  });
  const totalDurationSec = cursor;

  // Beat target: recorded pacing when present (raw — guard bounds
  // it), else the median recorded scene duration (measured from
  // this run, disclosed). Tempo only from recorded music BPM/beats.
  const durations = scenes
    .map((s) => s?.durationSec)
    .filter((d): d is number => typeof d === 'number')
    .sort((a, b) => a - b);
  const medianSceneSec = durations.length
    ? durations[Math.floor(durations.length / 2)]
    : NaN;
  const targetShotSec = input.targetPacingSec ?? medianSceneSec;
  const beats = Array.isArray(input.music?.beatTimestampsSec) && input.music.beatTimestampsSec.length
    ? input.music.beatTimestampsSec
    : undefined;
  const bpm = input.music?.bpm ?? undefined;
  if (!beats && bpm === undefined) {
    unmeasured.push(
      'beat tempo unmeasured: no recorded music BPM or beat timestamps on this run — beat plan is a target grid only, no tempo invented and no cut claimed beat-synced',
    );
  }

  const lutPresetId = input.lutPresetId ?? 'neutral';
  if (input.lutPresetId == null) {
    unmeasured.push(
      'colour look unchosen: neutral LUT (no colour shift) — disclosed default, not a grade claim',
    );
  }

  const plan = guardedPreRenderPlan({
    cues,
    // Scene-window cues are contiguous by design (next cue starts
    // at the cut); the 0.08s flicker-gap default would warn on
    // every scene boundary. Overlap stays an error.
    captionOpts: { minGapSec: 0 },
    beat: { durationSec: totalDurationSec, targetShotSec, beatTimesSec: beats, bpm },
    lutPresetId,
    cubePath: input.cubePath ?? undefined,
  });
  warnings.push(...plan.warnings);

  // Classify: corrupt blocks both modes; absent caption text is
  // unmeasured (agency blocks, personal warns disclosed).
  const captionCodes = plan.guards.caption.errorCodes;
  const captionUnmeasuredOnly =
    captionCodes.length > 0 && captionCodes.every((c) => c === 'no-cues' || c === 'empty');
  if (captionUnmeasuredOnly) {
    unmeasured.push(
      `captions unmeasured: ${plan.guards.caption.blocks.join(' ')} Caption QC cannot pass on absent text.`,
    );
  }
  const blocks: string[] = [
    ...windowBlocks,
    ...plan.guards.beat.blocks.map((b) => `Beat grid: ${b}`),
    ...plan.guards.lut.blocks.map((b) => `LUT: ${b}`),
    ...(captionUnmeasuredOnly
      ? mode === 'agency'
        ? plan.guards.caption.blocks.map((b) => `Caption QC (agency, unmeasured blocks): ${b}`)
        : []
      : plan.guards.caption.blocks.map((b) => `Caption QC: ${b}`)),
  ];
  const allowed = blocks.length === 0;
  const verdict: PreRenderGateResult['verdict'] = !allowed
    ? 'block'
    : unmeasured.length || warnings.length
      ? 'warn'
      : 'pass';
  const lutFilterToApply =
    allowed && plan.guards.lut.filter && plan.guards.lut.filter !== 'null'
      ? plan.guards.lut.filter
      : null;
  return {
    version: BATCH32_PRERENDER_VERSION,
    allowed,
    verdict,
    mode,
    blocks,
    warnings,
    unmeasured,
    plan,
    lutFilterToApply,
    lutPresetId,
    captionLabel: plan.guards.caption.label,
    beatLabel: plan.guards.beat.label,
    disclosure:
      `Pre-render gate (${BATCH32_PRERENDER_VERSION}, ${mode}): caption QC + beat grid + LUT guard ran before encoding. ` +
      `Verdict ${verdict}. ${plan.guards.caption.label}. ${plan.guards.beat.label} ` +
      `(target shot ${String(targetShotSec)}s from ${input.targetPacingSec != null ? 'recorded target pacing' : 'median recorded scene duration'}; ` +
      'beat cuts gated/disclosed, scene boundaries unchanged as approved). ' +
      `${plan.guards.lut.label ?? 'LUT blocked'}${lutFilterToApply ? ' — guarded filter spliced into the render filtergraph before captions' : ' — no LUT filter spliced'}. ` +
      `${unmeasured.length ? `Unmeasured: ${unmeasured.join(' ')} ` : ''}` +
      'Corrupt plans block both modes; unmeasured captions block agency and warn disclosed in personal — never a pass. ' +
      'Human approval gate applies; auto-publish OFF. Zero quota.',
    approvalRequired: true,
    autoPublish: false,
  };
}

export interface GuardedScoreComparison {
  comparable: boolean;
  verdict: StrictVerdict;
  label: string | null;
  /** Score delta only when judges are recorded-identical and both
   * scores are finite; otherwise null — never quote the delta. */
  delta: number | null;
  disclosure: string;
}

export function guardedScoreComparison(input: {
  current: JudgeIdentity;
  previous: JudgeIdentity;
  currentScore?: number | null;
  previousScore?: number | null;
}): GuardedScoreComparison {
  const judge = strictJudgeComparability(input.current, input.previous);
  const scoresOk =
    typeof input.currentScore === 'number' && Number.isFinite(input.currentScore)
    && typeof input.previousScore === 'number' && Number.isFinite(input.previousScore);
  return {
    comparable: judge.comparable,
    verdict: judge.verdict,
    label: judge.label,
    delta: judge.comparable && scoresOk
      ? Math.round(((input.currentScore as number) - (input.previousScore as number)) * 100) / 100
      : null,
    disclosure:
      'Score comparison guard: deltas exist only under a recorded, identical judge. Human approval gate applies; auto-publish OFF. Zero quota.',
  };
}
