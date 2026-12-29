import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile, execFileSync } from 'child_process';
import { promisify } from 'util';
import { createHash } from 'crypto';
const execFileAsync = promisify(execFile);
import type {
  BrandKit,
  CaptionAnimationStyleId,
  CreatorWorkspace,
  KaraokeCaptionStyleId,
  KenBurnsPreset,
  ReelRun,
  SceneTransitionType,
} from '../src/types/studio';
import { buildAssSubtitleForRun, captionBandWindows, captionLayoutForFrame, escapeAssText, formatAssTimestamp, type CaptionBandWindow } from '../src/lib/assBuilder';
import { MIN_CAPTION_BACKING_ALPHA } from '../src/lib/captionRules';
import { KARAOKE_STYLES, createDefaultBrandKit, sanitizeBrandKit } from '../src/lib/desktopFeatures';
import { getTransitionDurationSec } from '../src/lib/editingEffects';
import { computeMusicDuckingGain } from '../src/lib/mediaSourcing';
import { measureLoudnessWithFfmpeg, measureLoudnessWithFfmpegAsync, type LoudnessResult } from './loudnessMeasure';
import { renderPlanFingerprint } from './exportManifest';
import { sanitizeEarsWordMarks } from '../src/lib/ttsEarsHarness';
import {
  consumeRenderPlanDry,
  type RenderPlanConsumption,
} from './batch31RenderPlanConsume';
import type { RenderPlanInput, RenderPlanMode } from '../src/lib/batch30RenderPlan';
import {
  probeApprovalSurface,
  type ProbeGate,
  type ProbeRecomputeExpectation,
  type ProbeSidecarRecord,
} from './batch31ProbeWiring';
import {
  preRenderGateForRun,
  type PreRenderGateResult,
} from '../src/lib/batch31Wiring';
import { sampleCompositeNightForRender } from './nightFrameSampler';
import { groundingTextSensitive } from '../src/lib/groundingPolicy';
import { isSafeLocalStagedPath } from './ffprobeVerify';
import {
  planFormatSeamSplice,
  type FormatSeamRequest,
  type FormatSeamSplicePlan,
} from './formatSeamSplice';

/** Batch 82 filtergraph/arg guards: every exported builder
 * validates dimensions/durations/measured values as finite
 * in-range numbers before templating (a string/NaN/1e12 value
 * previously spliced straight into the filtergraph), labels and
 * stamps are screened before echo, and probe inputs are safe
 * local paths only. Throws are generic (withheld). */
const dim82 = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 16 && v <= 7680;
const dur82 = (v: unknown, max = 3600): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= max;
function assertDims82(W: unknown, H: unknown): void {
  if (!dim82(W) || !dim82(H)) {
    throw new Error('Render dimensions are corrupt/out of bound (withheld)');
  }
}
const screenedEcho82 = (v: unknown): string =>
  typeof v === 'string' && v.length <= 128
    && (/^(?:rpf-)?[0-9a-f]{16,64}$/.test(v) || !groundingTextSensitive(v))
    ? v : '(withheld)';
import {
  planSeamRenderApply,
  seamRenderFingerprint,
  type SeamRenderApplyResult,
} from './seamRenderApply';
import type { CompositeNightResult } from '../src/lib/nightSampler';

/**
 * Batch 31 pre-render gate surface: render-plan dry consumption +
 * ffprobe sidecar recompute, aggregated. Blocked plan/probe or
 * agency-unmeasured refuses the render (409 shape); personal
 * unmeasured warns disclosed. Licence surfaced, never cleared;
 * approval gate on, auto-publish OFF.
 */
export function preRenderGateBatch31(input: {
  plan?: unknown;
  planInput?: RenderPlanInput;
  mode?: RenderPlanMode;
  probeAssets?: Array<{ assetId: string; sidecar: ProbeSidecarRecord | null; expect: ProbeRecomputeExpectation }>;
  nowISO?: string;
}): {
  allowed: boolean; status: 200 | 409;
  renderPlan: RenderPlanConsumption;
  probe: (ProbeGate & { perAsset: Array<{ assetId: string; gate: ProbeGate }> }) | null;
  blocks: string[]; warnings: string[];
  approvalRequired: true; autoPublish: false;
} {
  const renderPlan = consumeRenderPlanDry({
    plan: input.plan, input: input.planInput, mode: input.mode, nowISO: input.nowISO,
  });
  const probe = input.probeAssets ? probeApprovalSurface({ assets: input.probeAssets }) : null;
  const blocks = [...renderPlan.blocks, ...(probe?.blocks ?? [])];
  const warnings = [...renderPlan.warnings, ...(probe?.warnings ?? [])];
  const allowed = renderPlan.allowed && (probe?.allowed ?? true);
  return {
    allowed, status: allowed ? 200 : 409, renderPlan, probe, blocks, warnings,
    approvalRequired: true, autoPublish: false,
  };
}

/** MP4 metadata key carrying the render-plan fingerprint stamp. */
export const PLAN_FINGERPRINT_METADATA_KEY = 'proofcut_plan_fingerprint';
import { compileEditPlan } from '../src/lib/editPlan';
import { resolveMediaPath } from './stockMedia';
import { flashPop, inkblotMatchCut, slowShutterSwipe } from './transitionPresets';
import {
  focalTargetFrac,
  isValidFocalPoint,
  type FocalPoint,
} from '../src/lib/compositionScore';
import {
  TEXT_CARD_HAIRLINE_HEX,
  TEXT_CARD_MATTE_HEX,
  TEXT_CARD_PANEL_HEX,
  TEXT_CARD_RULE_HEX,
  TEXT_CARD_RULE_SEGMENTS,
  TEXT_CARD_SCALE_TO,
  TEXT_CARD_SETTLE_SEC,
  TEXT_CARD_SETTLE_TRAVEL_FRAC,
  ffmpegColor,
  isTextCardScene,
  planTextCardBeats,
  textCardLayout,
} from '../src/lib/textCardTreatment';
import { creatorMaterialRole } from '../src/lib/creatorVisualLane';
import {
  PROOF_BAR_HEX,
  PROOF_HAIRLINE_HEX,
  PROOF_PAPER_HEX,
  PROOF_RULE_HEX,
  buildProofCardAssEvents,
  proofCardLayout,
  proofRowRevealSec,
  type ProofCardPlan,
} from '../src/lib/proofCard';
import { creatorPlaceholderPreviewState, wrapCreatorPlaceholderText } from '../src/lib/sceneCardPreview';
import {
  HOOK_CARD_HAIRLINE_HEX,
  HOOK_CARD_PAPER_HEX,
  HOOK_CARD_RULE_HEX,
  buildHookCardAssEvents,
  hookCardLayout,
  hookCardLineRevealSec,
  isHookCardScene,
  type HookCardPlan,
} from '../src/lib/hookVisualMatch';


/** Edit-plan execution report: which compiled steps this render actually
 * executes vs records for manual review. Honest by construction — a step
 * is only "executed" if the render lane implements it today. */
export interface EditPlanExecutionReport {
  executedTechniqueIds: string[];
  recordedOnlyTechniqueIds: string[];
  transitionBySceneIndex: Record<number, SceneTransitionType>;
  kenBurnsBySceneIndex: Record<number, KenBurnsPreset>;
  captionAnimation?: CaptionAnimationStyleId;
  /** Seconds of final blend back to the opening frame; 0 = no loop rendered. */
  loopBlendSec: number;
}
const RENDER_EXECUTED = new Set(['crossfade','whip-pan','zoom-transition','hard-cut','keyframed-transform','ken-burns','kinetic-captions','caption-safe-placement','loudness-normalise','export-vertical-master','export-approval-gate','credit-line','pacing-band','hook-first-frame','seamless-loop']);
/** Seamless-loop plan: final blendSec crossfades the last scene back to
 * the opening frame, inside the same total duration. Enabled by the run's
 * loopStrategy or an edit-plan seamless-loop technique. Pure/testable. */
export function planSeamlessLoop(run: ReelRun, totalDurationSec: number, sceneCount: number): { enabled: boolean; blendSec: number; offsetSec: number } {
  // Batch 87 owner fix (batch86 hunt): finite/integer-validate the
  // timeline inputs — Infinity duration previously returned an
  // Infinity offsetSec (JSON null downstream) and a fractional
  // sceneCount enabled the loop. Throwing getters fail closed
  // with a generic disabled plan, never echoing input text.
  try {
    if (!run || typeof run !== 'object'
      || typeof totalDurationSec !== 'number'
      || !Number.isFinite(totalDurationSec)
      || totalDurationSec <= 0 || totalDurationSec > 3600
      || !Number.isInteger(sceneCount)
      || sceneCount < 0 || sceneCount > 200) {
      return { enabled: false, blendSec: 0, offsetSec: 0 };
    }
    const scenes = run.editPlan?.scenes;
    const node = (Array.isArray(scenes) ? scenes : [])
      .flatMap((sc) => (Array.isArray(sc?.techniques) ? sc.techniques : []))
      .find((t) => t?.techniqueId === 'seamless-loop')
      ?? (Array.isArray(run.editPlan?.globalTechniques)
        ? run.editPlan.globalTechniques : [])
        .find((t) => t?.techniqueId === 'seamless-loop');
    const enabled = sceneCount >= 2 && totalDurationSec > 2
      && (run.loopStrategy === 'seamless_loop' || Boolean(node));
    const rawBlend = (node?.params as { blendSec?: unknown } | undefined)?.blendSec;
    const blendSec = enabled
      ? Math.min(0.6, Math.max(0.2,
        typeof rawBlend === 'number' && Number.isFinite(rawBlend) ? rawBlend : 0.4))
      : 0;
    const offsetSec = Math.max(0,
      Math.round((totalDurationSec - blendSec) * 1000) / 1000);
    if (!Number.isFinite(offsetSec) || !Number.isFinite(blendSec)) {
      return { enabled: false, blendSec: 0, offsetSec: 0 };
    }
    return { enabled, blendSec, offsetSec };
  } catch {
    return { enabled: false, blendSec: 0, offsetSec: 0 };
  }
}

export function planEditPlanRenderExecution(run: ReelRun): EditPlanExecutionReport {
  const sceneCount = run.editPlan?.scenes.length ?? run.scenes?.length ?? 0;
  const totalSec = (run.editPlan?.scenes ?? []).reduce((a, sc) => a + (sc.durationSec || 0), 0);
  const report: EditPlanExecutionReport = { executedTechniqueIds: [], recordedOnlyTechniqueIds: [], transitionBySceneIndex: {}, kenBurnsBySceneIndex: {}, loopBlendSec: planSeamlessLoop(run, totalSec || 10, Math.max(sceneCount, 2)).blendSec };
  if (!run.editPlan) return report;
  const { steps } = compileEditPlan(run.editPlan);
  for (const step of steps) {
    const executed = RENDER_EXECUTED.has(step.techniqueId) && step.kind !== 'manual-review';
    (executed ? report.executedTechniqueIds : report.recordedOnlyTechniqueIds).push(step.techniqueId);
  }
  run.editPlan.scenes.forEach((scene, idx) => {
    const node = scene.techniques.find((t) => ['crossfade','whip-pan','zoom-transition'].includes(t.techniqueId));
    if (node) report.transitionBySceneIndex[idx] = node.techniqueId === 'whip-pan' ? 'whip_pan' : node.techniqueId === 'zoom-transition' ? 'zoom_cut' : 'crossfade';
  });
  run.editPlan.scenes.forEach((scene, idx) => {
    const zoom = scene.techniques.find((t) => t.techniqueId === 'keyframed-transform' || t.techniqueId === 'ken-burns');
    if (zoom) {
      const from = Number((zoom.params as any)?.scaleFrom ?? 1);
      const to = Number((zoom.params as any)?.scaleTo ?? 1.15);
      report.kenBurnsBySceneIndex[idx] = to >= from ? 'zoom_in_center' : 'zoom_out_center';
    }
  });
  const captionNode = run.editPlan.scenes.flatMap((sc) => sc.techniques).find((t) => t.techniqueId === 'kinetic-captions');
  const style = String((captionNode?.params as any)?.style ?? '');
  const valid = ['split_flap','typewriter','mask_rise','word_stagger','marker_highlight'];
  if (valid.includes(style)) report.captionAnimation = style as CaptionAnimationStyleId;
  return report;
}

export const SERVER_RENDER_WIDTH = 1080;
export const SERVER_RENDER_HEIGHT = 1920;
/** Integrated-loudness target for the voice+music mix (same as upload export). */
export const SERVER_RENDER_TARGET_LUFS = -14;
/** True-peak ceiling for rendered audio; QA fails above this. */
export const SERVER_RENDER_TRUE_PEAK_CEILING_DBTP = -1;
/** Export band -14..-16 LUFS, ±0.5 tolerance (batch 7; was ±2.5 around -14). */
export function loudnessWithinExportBand(lufs: number | null): boolean | null {
  return lufs == null ? null : lufs >= -16.5 && lufs <= -13.5;
}
/** Centre of the -14..-16 export band; every master/correction aims here. */
export const SERVER_RENDER_CENTRE_LUFS = -15;

/**
 * Master audio chain for every render branch (voice+music, voice-only,
 * music-only). Batch 5 defect: single-pass dynamic loudnorm alone does
 * NOT guarantee its TP value — the human-take render measured +2.3 dBTP
 * (limit -1) and TTS renders -0.8/-0.9 dBTP. Fix: loudnorm aims at
 * TP=-1.5, then a lookahead limiter at 192 kHz (oversampled, so sample
 * peaks approximate true peaks) caps at 0.841 (-1.5 dB, level=false so
 * no auto-level boost, latency compensated), leaving ~0.5 dB headroom
 * for AAC encoder overshoot. Measured on the real take fixture:
 * -14.6 LUFS / -1.5 dBTP after AAC (was -0.94 dBTP).
 */
export function buildMasterAudioChain(measured?: { integratedLufs: number; truePeakDb: number; loudnessRangeLu: number; inputThresh?: number; targetOffset?: number } | null): string {
  // Batch 7 two-pass: premix measured first, then linear loudnorm to
  // -15 LUFS (centre of -14..-16 band) so quiet human takes land in
  // tolerance instead of dynamic single-pass undershoot (-16.7 in B6).
  // Batch 82: EVERY measured field finite/in-range, getter-safe —
  // previously only integratedLufs was checked, the rest templated
  // verbatim into the filtergraph.
  let m: typeof measured = null;
  try { m = measured ?? null; } catch { m = null; }
  const inRange = (v: unknown, lo: number, hi: number): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  let measuredOk = false;
  try {
    measuredOk = !!m && inRange(m.integratedLufs, -99, 10)
      && inRange(m.truePeakDb, -99, 20) && inRange(m.loudnessRangeLu, 0, 50)
      && inRange(m.inputThresh ?? -30, -99, 0)
      && inRange(m.targetOffset ?? 0, -99, 99);
  } catch { measuredOk = false; }
  if (m && measuredOk) {
    const fmt82 = (v: number) => String(Math.round(v * 10000) / 10000);
    return (
      `loudnorm=I=${SERVER_RENDER_CENTRE_LUFS}:TP=-1.5:LRA=11:measured_I=${fmt82(m.integratedLufs)}:measured_TP=${fmt82(m.truePeakDb)}:measured_LRA=${fmt82(m.loudnessRangeLu)}:measured_thresh=${fmt82(m.inputThresh ?? -30)}:offset=${fmt82(m.targetOffset ?? 0)}:linear=true,` +
      'aresample=48000,' +
      'alimiter=limit=0.75:attack=1:release=30:level=false'
    );
  }
  return (
    // Batch 8: single-pass fallback also aims at the band centre (-15),
    // not the -14 edge, so an unmeasurable premix cannot centre high.
    `loudnorm=I=${SERVER_RENDER_CENTRE_LUFS}:TP=-1.5:LRA=11,` +
    // Batch 6: limiter at 48 kHz, not oversampled — the 192 kHz alimiter
    // let a quiet human take + dynamic loudnorm overshoot to +2.2 dBTP
    // (reproduced offline; same chain at 48 kHz measures -2.47 dBTP).
    'aresample=48000,' +
    'alimiter=limit=0.75:attack=1:release=30:level=false'
  );
}

/**
 * Batch 8 LUFS centring: premix-to-final divergence correction.
 * The premix two-pass chain lands off-centre when the take has a high
 * crest factor: loudnorm linear=true falls back to dynamic when the
 * gain to -15 would breach TP=-1.5, dynamic undershoots integrated
 * loudness, and the 0.75 limiter shaves what is left (live B7:
 * -16.2 LUFS vs -15 target; synthetic high-crest fixture: -16.65).
 * The render therefore measures the FINAL mix and applies corrective
 * volume+limiter passes (video stream-copied) until centred.
 * Pure planner: null when already within ±0.4 LU of centre.
 * When true peak leaves no headroom, the limiter eats roughly half
 * the applied gain (measured: +1.65 dB needed, +3.63 dB applied,
 * +1.44 LU realised, TP -1.61), so constrained passes overshoot by
 * 2.2x, capped at +4 dB per pass; the loop re-measures and stops.
 */
export function planLoudnessCorrection(
  measuredLufs: number | null,
  measuredTruePeakDb: number | null,
): { gainDb: number; neededDb: number; truePeakConstrained: boolean } | null {
  if (measuredLufs == null || !Number.isFinite(measuredLufs)) return null;
  const neededDb = Math.round((SERVER_RENDER_CENTRE_LUFS - measuredLufs) * 100) / 100;
  if (Math.abs(neededDb) <= 0.4) return null;
  const clampedNeeded = Math.max(-6, Math.min(6, neededDb));
  // Limiter ceiling is 0.75 (-2.5 dB sample peak); if the needed gain
  // would push true peak past ~-2.2 dBTP the limiter will shave it.
  const truePeakConstrained =
    clampedNeeded > 0 &&
    measuredTruePeakDb != null &&
    Number.isFinite(measuredTruePeakDb) &&
    measuredTruePeakDb + clampedNeeded > -2.2;
  const gainDb = truePeakConstrained
    ? Math.min(4, Math.round(clampedNeeded * 2.2 * 100) / 100)
    : clampedNeeded;
  return { gainDb, neededDb, truePeakConstrained };
}

/** Corrective pass filter: gain into the same 48 kHz limiter the master
 * chain uses, so true peak stays capped while integrated loudness moves. */
export function buildLoudnessCorrectionFilter(gainDb: number): string {
  if (typeof gainDb !== 'number' || !Number.isFinite(gainDb) || gainDb < -24 || gainDb > 24) {
    throw new Error('Loudness correction gain is corrupt/out of bound (withheld)');
  }
  return `aresample=48000,volume=${gainDb.toFixed(2)}dB,alimiter=limit=0.75:attack=1:release=30:level=false`;
}

export interface ScenePunch {
  sceneIndex: number;
  /** Global render-timeline second the punch fires. */
  atSec: number;
  sceneStartSec: number;
  durationSec: number;
  source: 'verdict_midpoint' | 'stored';
}

/** Verdict scenes at/above this duration get a mid-point interrupt. */
export const PUNCH_MIN_SCENE_SEC = 2.0;
/** Punch zoom depth (+10%, decaying) — same envelope batch 7 proved on images. */
export const PUNCH_ZOOM = 0.1;
export const PUNCH_DECAY_SEC = 0.36;

/**
 * Batch 8 unified punch plan. One plan for every scene type — video,
 * stock/image and text-card scenes are treated identically, which the
 * old per-type paths were not (video punchInAtSec was accepted and
 * silently ignored by the motion crop; text-card punches were nulled
 * at resolve time, so only image scenes ever punched).
 * Verdict runs: punch at the EXACT midpoint of the final (voice
 * re-timed) scene duration for scenes >= 2.0s, derived here from the
 * durations the render actually uses — a stored punchInAtSec from
 * before re-timing can never fire off-centre. Other runs keep their
 * stored key-line punch, clamped inside the scene window.
 */
export function planScenePunches(
  scenes: Array<{ durationSec: number; punchInAtSec?: number | null }>,
  opts?: { verdictVariant?: boolean },
): ScenePunch[] {
  const punches: ScenePunch[] = [];
  // Batch 87: throwing getters (scene element, durationSec,
  // punchInAtSec, opts) fail closed per scene with no echo —
  // previously punchInAtSec/opts getters threw guarantee-phone
  // text straight out of the planner.
  let verdictVariant = false;
  try { verdictVariant = opts?.verdictVariant === true; } catch { return punches; }
  let sceneTotal = 0;
  try {
    if (!Array.isArray(scenes) || scenes.length > 200) return punches;
    sceneTotal = scenes.length;
  } catch { return punches; }
  let cursor = 0;
  for (let sceneIndex = 0; sceneIndex < sceneTotal; sceneIndex++) {
    let sc: { durationSec: number; punchInAtSec?: number | null } | undefined;
    let rawDur: unknown;
    try {
      sc = scenes[sceneIndex];
      rawDur = sc?.durationSec;
    } catch { rawDur = undefined; }
    const durationSec = dur82(rawDur, 3600) ? rawDur : 0;
    const sceneStartSec = Math.round(cursor * 1000) / 1000;
    cursor += durationSec;
    if (verdictVariant) {
      if (durationSec >= PUNCH_MIN_SCENE_SEC) {
        punches.push({
          sceneIndex,
          atSec: Math.round((sceneStartSec + durationSec / 2) * 1000) / 1000,
          sceneStartSec,
          durationSec,
          source: 'verdict_midpoint',
        });
      }
      continue;
    }
    let stored: unknown;
    try { stored = sc?.punchInAtSec; } catch { stored = undefined; }
    if (typeof stored === 'number' && Number.isFinite(stored) && durationSec >= 0.8) {
      const local = Math.max(0.3, Math.min(durationSec - 0.3, stored));
      punches.push({
        sceneIndex,
        atSec: Math.round((sceneStartSec + local) * 1000) / 1000,
        sceneStartSec,
        durationSec,
        source: 'stored',
      });
    }
  }
  return punches;
}

/**
 * The one punch filter, applied once to the finished frame (after
 * scene concat, card overlays, caption band and ASS) so the interrupt
 * is visible on every scene type — including text cards, whose only
 * visible content is the caption/list text itself. Animated scale
 * (eval=frame; crop w/h cannot animate, scale has no timeline enable)
 * into a fixed centre crop: zoom jumps +10% at the punch instant and
 * decays linearly to 1.0 over 0.36s, exactly the batch 7 envelope.
 * Outside punch windows the scale is 1.0 (identity). Null when no
 * punches, so punch-free renders keep the untouched graph.
 */
export function buildUnifiedPunchFilter(
  punchTimesSec: number[],
  width: number,
  height: number,
): string | null {
  assertDims82(width, height);
  if (!Array.isArray(punchTimesSec)) return null;
  const times = punchTimesSec
    .filter((t) => typeof t === 'number' && Number.isFinite(t) && t >= 0 && t <= 3600)
    .slice(0, 200);
  if (!times.length) return null;
  const envelope = times
    .map((t) => {
      const start = t.toFixed(3);
      const end = (t + PUNCH_DECAY_SEC).toFixed(3);
      // max(0,...): at the decay-end frame (between() is inclusive)
      // float rounding can make (t-start)/decay a hair over 1, so
      // the envelope went epsilon-negative and trunc(.../2)*2
      // dropped the scaled frame 2px under the crop size
      // (punch at 6.0s: t=6.36 scaled 538x958, crop=540:960
      // rejected as too big). Clamp the envelope at 0, and clamp
      // each scaled dimension at the crop size below, so the
      // crop input can never be smaller than the crop.
      return `if(between(t,${start},${end}),${PUNCH_ZOOM}*max(0,1-(t-${start})/${PUNCH_DECAY_SEC}),0)`;
    })
    .join('+');
  return (
    `scale=w='max(${width},trunc(iw*(1+${envelope})/2)*2)':h='max(${height},trunc(ih*(1+${envelope})/2)*2)':eval=frame:flags=bilinear,` +
    `crop=${width}:${height}:(iw-ow)/2:(ih-oh)/2,setsar=1,format=yuv420p`
  );
}

/**
 * Batch 9 text-card designed treatment filter (see
 * src/lib/textCardTreatment.ts for the shared geometry/rationale).
 * Applied to the warm-charcoal matte input of a text-card scene,
 * before concat/xfade and before the ASS type layer: inset panel
 * with a stepped settle-in, brass rule drawing itself along the
 * panel top + spine in 12 timeline steps, ruled hairlines appearing
 * at beat times (no static stretch over 1.6s, however long the
 * scene), then a slow 1.0 -> 1.025 scale of the matte/panel layer
 * under the static type. drawbox geometry cannot animate with `t`
 * (evaluated once at configure time, verified synthetically), so
 * every moving element is a timeline `enable` step; only the scale
 * is continuous. The scale is zoompan (centre-anchored): an
 * eval=frame scale + crop drifts top-left because crop x/y are
 * configure-time only, which pushed the panel into the subtitle
 * zone (verified synthetically, batch 9).
 */
export function buildTextCardFilter(params: {
  width: number;
  height: number;
  durationSec: number;
}): string {
  const { width: W, height: H } = params;
  assertDims82(W, H);
  if (!dur82(params.durationSec)) throw new Error('Text-card duration is corrupt (withheld)');
  const dur = Math.max(0.1, params.durationSec);
  const layout = textCardLayout(W, H);
  const { panel, rulePx, hairline } = layout;
  const panelCol = ffmpegColor(TEXT_CARD_PANEL_HEX);
  const ruleCol = ffmpegColor(TEXT_CARD_RULE_HEX);
  const hairCol = ffmpegColor(TEXT_CARD_HAIRLINE_HEX);
  const parts: string[] = [`fps=${FPS}`, `scale=${W}:${H}`, 'format=yuv420p', 'setsar=1'];
  // Panel with stepped settle-in (travel shrinks to 0 by SETTLE_SEC).
  const travelPx = Math.round(H * TEXT_CARD_SETTLE_TRAVEL_FRAC);
  const settleSteps: Array<{ offset: number; enable: string }> = [
    { offset: travelPx, enable: `lt(t,${(TEXT_CARD_SETTLE_SEC / 2).toFixed(3)})` },
    { offset: Math.round(travelPx / 2), enable: `between(t,${(TEXT_CARD_SETTLE_SEC / 2).toFixed(3)},${TEXT_CARD_SETTLE_SEC.toFixed(3)})` },
    { offset: 0, enable: `gte(t,${TEXT_CARD_SETTLE_SEC.toFixed(3)})` },
  ];
  for (const step of settleSteps) {
    parts.push(
      `drawbox=x=${panel.x}:y=${panel.y + step.offset}:w=${panel.w}:h=${panel.h}:color=${panelCol}:t=fill:enable='${step.enable}'`,
    );
  }
  // Ruled hairlines revealed at beat times, behind the type layer.
  const beats = planTextCardBeats(dur);
  hairline.ys.forEach((y, i) => {
    const at = beats.beatTimesSec[i];
    if (at == null) return;
    parts.push(
      `drawbox=x=${hairline.x}:y=${y}:w=${hairline.w}:h=${hairline.thicknessPx}:color=${hairCol}:t=fill:enable='gte(t,${at.toFixed(3)})'`,
    );
  });
  // Brass rule drawing itself: top edge left->right, spine top->bottom,
  // one segment per step so progress is visible throughout the scene.
  const segW = panel.w / TEXT_CARD_RULE_SEGMENTS;
  const segH = panel.h / TEXT_CARD_RULE_SEGMENTS;
  for (let i = 0; i < TEXT_CARD_RULE_SEGMENTS; i++) {
    const at = ((i * dur) / TEXT_CARD_RULE_SEGMENTS).toFixed(3);
    parts.push(
      `drawbox=x=${Math.round(panel.x + i * segW)}:y=${panel.y}:w=${Math.ceil(segW) + 1}:h=${rulePx}:color=${ruleCol}:t=fill:enable='gte(t,${at})'`,
    );
    parts.push(
      `drawbox=x=${panel.x}:y=${Math.round(panel.y + i * segH)}:w=${rulePx}:h=${Math.ceil(segH) + 1}:color=${ruleCol}:t=fill:enable='gte(t,${at})'`,
    );
  }
  // Panel bottom hairline closes the page; static, dim.
  parts.push(
    `drawbox=x=${panel.x}:y=${panel.y + panel.h - hairline.thicknessPx}:w=${panel.w}:h=${hairline.thicknessPx}:color=${hairCol}:t=fill`,
  );
  // Slow centre-anchored scale of the matte/panel layer under the
  // static ASS type (zoompan, d=1 frame per input frame).
  const zoom = (TEXT_CARD_SCALE_TO - 1).toFixed(3);
  const frames = Math.max(1, Math.round(dur * FPS));
  parts.push(
    `zoompan=z='1+${zoom}*min(on/${frames},1)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS}`,
    'setsar=1',
    'format=yuv420p',
  );
  return parts.join(',');
}

/**
 * Batch 10B proof-card filter: plain paper receipt on the warm
 * matte. Paper, header rule, row hairlines and proportional ink
 * bars are drawbox (stepped reveal per row, same stagger as the ASS
 * text events from buildProofCardAssEvents). Bars exist only where
 * the plan marked a comparable group — geometry comes from the
 * shared proofCardLayout so preview parity is exact. No gradients,
 * no neon, no pills: off-white paper, ink, one muted rule.
 */
export function buildProofCardFilter(params: {
  width: number;
  height: number;
  durationSec: number;
  plan: ProofCardPlan;
  placement?: 'upper' | 'lower';
}): string {
  const { width: W, height: H } = params;
  assertDims82(W, H);
  if (!dur82(params.durationSec) || !params.plan || !Array.isArray(params.plan.lines)
    || params.plan.lines.length > 50) {
    throw new Error('Proof-card plan/duration is corrupt (withheld)');
  }
  const layout = proofCardLayout(W, H, params.plan.lines, params.placement);
  const paper = ffmpegColor(PROOF_PAPER_HEX);
  const rule = ffmpegColor(PROOF_RULE_HEX);
  const hair = ffmpegColor(PROOF_HAIRLINE_HEX);
  const bar = ffmpegColor(PROOF_BAR_HEX);
  const { paper: rect } = layout;
  const parts: string[] = [`fps=${FPS}`, `scale=${W}:${H}`, 'format=yuv420p', 'setsar=1'];
  // Paper with a plain offset edge (second sheet line, bottom+right).
  parts.push(`drawbox=x=${rect.x + 6}:y=${rect.y + 8}:w=${rect.w}:h=${rect.h}:color=${hair}:t=fill`);
  parts.push(`drawbox=x=${rect.x}:y=${rect.y}:w=${rect.w}:h=${rect.h}:color=${paper}:t=fill`);
  // Header rule under "FROM YOUR NOTE".
  parts.push(
    `drawbox=x=${rect.x}:y=${layout.ruleY}:w=${rect.w}:h=${Math.max(2, Math.round(H * 0.0016))}:color=${rule}:t=fill`,
  );
  layout.rows.forEach((row, i) => {
    const at = proofRowRevealSec(i).toFixed(2);
    parts.push(
      `drawbox=x=${rect.x + Math.round(W * 0.055)}:y=${row.hairlineY}:w=${rect.w - Math.round(W * 0.11)}:h=1:color=${hair}:t=fill:enable='gte(t,${at})'`,
    );
    if (row.bar) {
      // Bar grows in 4 steps to its proportional width (drawbox
      // geometry is configure-time only, so steps via enable).
      for (let step = 1; step <= 4; step++) {
        const w = Math.max(2, Math.round((row.bar.w * step) / 4));
        const t0 = (proofRowRevealSec(i) + (step - 1) * 0.09).toFixed(2);
        const enable = step < 4
          ? `between(t,${t0},${(proofRowRevealSec(i) + step * 0.09).toFixed(2)})`
          : `gte(t,${t0})`;
        parts.push(
          `drawbox=x=${row.bar.x}:y=${row.bar.y}:w=${w}:h=${row.bar.h}:color=${bar}:t=fill:enable='${enable}'`,
        );
      }
    }
  });
  return parts.join(',');
}

/**
 * Batch 11A hook-card filter: plain paper card on the warm charcoal
 * matte (same family as textCardTreatment/proofCard). Paper, offset
 * sheet edge, brass rule and per-line hairlines are drawbox with
 * stepped reveals timed to the ASS text stagger; geometry comes
 * from the shared hookCardLayout. No gradients, no neon, no pills,
 * no rounded-card template chrome — off-white paper, ink, one rule.
 * The card shows only the hook verbatim (stake figure copied from
 * the hook); it never invents a figure or claim.
 */
export function buildHookCardFilter(params: {
  width: number;
  height: number;
  durationSec: number;
  plan: HookCardPlan;
}): string {
  const { width: W, height: H } = params;
  assertDims82(W, H);
  if (!dur82(params.durationSec) || !params.plan) {
    throw new Error('Hook-card plan/duration is corrupt (withheld)');
  }
  const layout = hookCardLayout(W, H, params.plan);
  const paper = ffmpegColor(HOOK_CARD_PAPER_HEX);
  const rule = ffmpegColor(HOOK_CARD_RULE_HEX);
  const hair = ffmpegColor(HOOK_CARD_HAIRLINE_HEX);
  const { paper: rect } = layout;
  const parts: string[] = [`fps=${FPS}`, `scale=${W}:${H}`, 'format=yuv420p', 'setsar=1'];
  parts.push(`drawbox=x=${rect.x + 6}:y=${rect.y + 8}:w=${rect.w}:h=${rect.h}:color=${hair}:t=fill`);
  parts.push(`drawbox=x=${rect.x}:y=${rect.y}:w=${rect.w}:h=${rect.h}:color=${paper}:t=fill`);
  parts.push(
    `drawbox=x=${rect.x}:y=${layout.ruleY}:w=${rect.w}:h=${Math.max(2, Math.round(H * 0.0016))}:color=${rule}:t=fill`,
  );
  layout.hairlineYs.forEach((y, i) => {
    const at = hookCardLineRevealSec(i).toFixed(2);
    parts.push(
      `drawbox=x=${rect.x + Math.round(W * 0.055)}:y=${y}:w=${rect.w - Math.round(W * 0.11)}:h=1:color=${hair}:t=fill:enable='gte(t,${at})'`,
    );
  });
  return parts.join(',');
}

/** Render timeout scales with reel length: fixed base + per-second budget,
 * capped, so a 30s 1080x1920 x264 render is not killed by a 45s cap sized
 * for 540x960 WebM. Pure so it is unit-testable. */
export function serverRenderTimeoutMs(totalDurationSec: number): number {
  const total = Number.isFinite(totalDurationSec) && totalDurationSec > 0 ? totalDurationSec : 24;
  return Math.min(600_000, Math.round(45_000 + total * 6_000));
}

export interface ServerRenderQa {
  width: number;
  height: number;
  durationSec: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  hasAudio: boolean;
  /** Measured integrated loudness of the rendered file; null = no audio or unmeasurable. Never invented. */
  measuredLufs: number | null;
  measuredTruePeakDb: number | null;
  loudnessWithinTolerance: boolean | null;
  /** Batch 18A: plan fingerprint read back from file metadata; null = unstamped. */
  stampedPlanFingerprint: string | null;
  /**
   * True/false when an expected fingerprint was supplied to the
   * probe; null when no expectation was given (stamp reported, not
   * judged). A false here fails QA — the file is not the plan's render.
   */
  planStampVerified: boolean | null;
  passed: boolean;
  notes: string[];
}

/**
 * Well-formed plan fingerprint: rpf-<32 hex> as minted by
 * renderPlanFingerprint, or a bare 16-64 hex digest (the shape
 * exportManifest already accepts). Anything else is forged.
 *
 * 20 Dec 2026 panel root cause (finance stamp "missing", fitness
 * ok): both files carried the stamp, but the finance hex
 * (rpf-a03a22b57ed25189661919379ac85947) contains a long digit
 * run that trips the prose sensitive-text screen (phone-shaped),
 * so parse withheld it to null and QA reported MISSING. A
 * shape-validated machine fingerprint is not prose: exact-shape
 * stamps are exempt from the sensitive screen everywhere they
 * are read/echoed; non-shape values stay screened as before.
 */
export const PLAN_FINGERPRINT_SHAPE = /^(?:rpf-)?[0-9a-f]{16,64}$/;
export function isPlanFingerprintShape(v: unknown): v is string {
  return typeof v === 'string' && PLAN_FINGERPRINT_SHAPE.test(v);
}

/**
 * Fold render-variant suffixes (LUT / seam / format-seam) into
 * the fingerprint hash so the stamped value always keeps the
 * canonical rpf-<32 hex> shape. Previously suffixes were
 * appended verbatim (rpf-....lut-warm), which every shape check
 * downstream (planStampVerdict, manifest audit) read as
 * malformed/missing even though the stamp was present.
 */
export function canonicalPlanFingerprint(
  base: string,
  variantParts: readonly string[] = [],
): string {
  const parts = variantParts.filter((v) => typeof v === 'string' && v.length > 0);
  if (parts.length === 0) return base;
  const digest = createHash('sha256')
    .update(`${base}|${parts.join('|')}`)
    .digest('hex')
    .slice(0, 32);
  return `rpf-${digest}`;
}

/** Parse ffprobe JSON (streams+format) into QA fields. Pure. */
export function parseRenderProbeJson(raw: string): Omit<ServerRenderQa, 'measuredLufs'|'measuredTruePeakDb'|'loudnessWithinTolerance'|'planStampVerified'|'passed'|'notes'> {
  if (typeof raw !== 'string' || raw.length > 1_048_576) {
    throw new Error('Render probe output is corrupt/oversize (withheld)');
  }
  const parsed = JSON.parse(raw) as {
    streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>;
    format?: { duration?: string; tags?: Record<string, string> };
  };
  const video = parsed.streams?.find((st) => st.codec_type === 'video');
  const audio = parsed.streams?.find((st) => st.codec_type === 'audio');
  const dur = Number(parsed.format?.duration);
  const tags = parsed.format?.tags ?? {};
  // ffprobe tag casing varies by container; read case-insensitively.
  const stampKey = Object.keys(tags).find(
    (k) => k.toLowerCase() === PLAN_FINGERPRINT_METADATA_KEY,
  );
  const stamp = stampKey ? String(tags[stampKey]).trim() : '';
  const codec82 = (v: unknown): string | null =>
    typeof v === 'string' && /^[a-z0-9_]+$/.test(v) ? v : null;
  const dimOr0 = (v: unknown): number =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 16384 ? v : 0;
  return {
    width: dimOr0(video?.width),
    height: dimOr0(video?.height),
    durationSec: Number.isFinite(dur) && dur > 0 && dur <= 86_400 ? Math.round(dur * 100) / 100 : null,
    videoCodec: codec82(video?.codec_name),
    audioCodec: codec82(audio?.codec_name),
    hasAudio: Boolean(audio),
    // Stamp echoes when canonical-shaped (exempt from the prose
    // sensitive screen — see PLAN_FINGERPRINT_SHAPE note) or
    // slug-shaped and screened (legacy suffixed stamps still
    // read back so the verdict can name the mismatch).
    stampedPlanFingerprint: stamp
      && (isPlanFingerprintShape(stamp)
        || (/^[A-Za-z0-9._-]{1,256}$/.test(stamp)
          && !groundingTextSensitive(stamp)))
      ? stamp : null,
  };
}

/**
 * Batch 18A plan-stamp verdict: null when no expectation was given
 * (stamp reported only); false on mismatch OR missing stamp when an
 * expectation exists — an unstamped artefact cannot verify.
 */
export function planStampVerdict(
  stamped: string | null,
  expected: string | undefined,
): { verified: boolean | null; note: string | null } {
  // Batch 87 owner fix (batch86 hunt): an expected fingerprint,
  // when supplied, must be non-empty and well-formed — an empty
  // string previously read as "no expectation" (verified null)
  // and a forged stamp equal to itself (e.g. a phone number)
  // verified true. Only an explicitly absent expectation
  // (undefined) reports without judging; malformed expectations
  // fail closed. Notes never echo unscreened input.
  if (expected === undefined) return { verified: null, note: null };
  if (typeof expected !== 'string' || !PLAN_FINGERPRINT_SHAPE.test(expected)) {
    return {
      verified: false,
      note: 'Render plan fingerprint expectation is malformed (withheld) — artefact cannot be verified against its plan; approval/export blocked disclosed until re-rendered with a canonical stamp.',
    };
  }
  if (typeof stamped === 'string' && PLAN_FINGERPRINT_SHAPE.test(stamped)
    && stamped === expected) {
    return { verified: true, note: `Render plan fingerprint stamp verified (${screenedEcho82(expected)}).` };
  }
  return {
    verified: false,
    note: stamped
      ? `Render plan fingerprint MISMATCH: file stamped ${screenedEcho82(stamped)}, plan is ${screenedEcho82(expected)} — this file was rendered from a different plan; approval/export blocked disclosed until re-rendered.`
      : `Render plan fingerprint stamp MISSING: expected ${screenedEcho82(expected)}, file metadata carries none — artefact cannot be verified against its plan; approval/export blocked disclosed until re-rendered with the stamp.`,
  };
}

/** Post-render QA: probe what was actually written (dims/codec/duration/
 * audio) and measure integrated LUFS with loudnorm analysis. Throws on
 * wrong dims/codec/duration or lost audio; LUFS is reported measured. */
export function probeServerRenderOutput(
  filePath: string,
  expected: { totalDurationSec: number; expectAudio: boolean; width?: number; height?: number; planFingerprint?: string }
): ServerRenderQa {
  if (!isSafeLocalStagedPath(filePath) || !dur82(expected?.totalDurationSec, 86_400)
    || typeof expected?.expectAudio !== 'boolean'
    || (expected.width !== undefined && !dim82(expected.width))
    || (expected.height !== undefined && !dim82(expected.height))) {
    throw new Error('Server render QA input is corrupt (withheld).');
  }
  const raw = execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration:format_tags',
    '-of', 'json', filePath,
  ], { encoding: 'utf8', timeout: 15_000, stdio: ['ignore', 'pipe', 'pipe'] });
  const probe = parseRenderProbeJson(raw);
  const notes: string[] = [];
  const expW = expected.width ?? SERVER_RENDER_WIDTH;
  const expH = expected.height ?? SERVER_RENDER_HEIGHT;
  if (probe.width !== expW || probe.height !== expH) {
    throw new Error(`Server render QA failed: rendered ${probe.width}x${probe.height}, expected ${expW}x${expH}.`);
  }
  if (probe.videoCodec !== 'h264') {
    throw new Error('Server render QA failed: video codec is not h264 (withheld).');
  }
  if (probe.durationSec == null || Math.abs(probe.durationSec - expected.totalDurationSec) > 0.75) {
    throw new Error('Server render QA failed: rendered duration does not match the plan (withheld).');
  }
  if (expected.expectAudio && !probe.hasAudio) {
    throw new Error('Server render QA failed: audio track was lost in the render.');
  }
  let measuredLufs: number | null = null;
  let measuredTruePeakDb: number | null = null;
  if (probe.hasAudio) {
    const loud = measureLoudnessWithFfmpeg(filePath, 'rendered mix');
    if (loud.measurement) {
      measuredLufs = loud.measurement.integratedLufs;
      measuredTruePeakDb = loud.measurement.truePeakDb;
    } else {
      notes.push(loud.note);
    }
  } else {
    notes.push('No audio track (text-led / no music); no LUFS claimed.');
  }
  const loudnessWithinTolerance =
    loudnessWithinExportBand(measuredLufs);
  if (loudnessWithinTolerance === false) {
    notes.push(`Measured ${measuredLufs} LUFS is outside the -14..-16 LUFS export band (±0.5 tolerance).`);
  }
  const truePeakOk =
    measuredTruePeakDb == null || measuredTruePeakDb <= SERVER_RENDER_TRUE_PEAK_CEILING_DBTP;
  if (!truePeakOk) {
    notes.push(`Measured true peak ${measuredTruePeakDb} dBTP exceeds the ${SERVER_RENDER_TRUE_PEAK_CEILING_DBTP} dBTP ceiling.`);
  }
  const stamp = planStampVerdict(probe.stampedPlanFingerprint, expected.planFingerprint);
  if (stamp.note) notes.push(stamp.note);
  return {
    ...probe, measuredLufs, measuredTruePeakDb, loudnessWithinTolerance,
    planStampVerified: stamp.verified,
    passed: loudnessWithinTolerance !== false && truePeakOk && stamp.verified !== false, notes,
  };
}

/** Async probe QA: ffprobe + loudness without blocking the event loop. */
export async function probeServerRenderOutputAsync(
  filePath: string,
  expected: { totalDurationSec: number; expectAudio: boolean; width?: number; height?: number; planFingerprint?: string }
): Promise<ServerRenderQa> {
  if (!isSafeLocalStagedPath(filePath) || !dur82(expected?.totalDurationSec, 86_400)
    || typeof expected?.expectAudio !== 'boolean'
    || (expected.width !== undefined && !dim82(expected.width))
    || (expected.height !== undefined && !dim82(expected.height))) {
    throw new Error('Server render QA input is corrupt (withheld).');
  }
  const { stdout } = await execFileAsync('ffprobe', [
    '-v','error','-show_entries','stream=codec_type,codec_name,width,height:format=duration:format_tags','-of','json',filePath,
  ], { timeout: 15_000, maxBuffer: 4*1024*1024 });
  const probe = parseRenderProbeJson(stdout);
  const notes: string[] = [];
  const expW = expected.width ?? SERVER_RENDER_WIDTH;
  const expH = expected.height ?? SERVER_RENDER_HEIGHT;
  if (probe.width !== expW || probe.height !== expH) throw new Error(`Server render QA failed: rendered ${probe.width}x${probe.height}, expected ${expW}x${expH}.`);
  if (probe.videoCodec !== 'h264') throw new Error('Server render QA failed: video codec is not h264 (withheld).');
  if (probe.durationSec == null || Math.abs(probe.durationSec - expected.totalDurationSec) > 0.75) throw new Error('Server render QA failed: rendered duration does not match the plan (withheld).');
  if (expected.expectAudio && !probe.hasAudio) throw new Error('Server render QA failed: audio track was lost in the render.');
  let measuredLufs: number|null = null; let measuredTruePeakDb: number|null = null;
  if (probe.hasAudio) {
    const loud = await measureLoudnessWithFfmpegAsync(filePath, 'rendered mix');
    if (loud.measurement) { measuredLufs = loud.measurement.integratedLufs; measuredTruePeakDb = loud.measurement.truePeakDb; }
    else notes.push(loud.note);
  } else notes.push('No audio track (text-led / no music); no LUFS claimed.');
  const loudnessWithinTolerance = loudnessWithinExportBand(measuredLufs);
  if (loudnessWithinTolerance === false) notes.push(`Measured ${measuredLufs} LUFS is outside the -14..-16 LUFS export band (±0.5 tolerance).`);
  const truePeakOk = measuredTruePeakDb == null || measuredTruePeakDb <= SERVER_RENDER_TRUE_PEAK_CEILING_DBTP;
  if (!truePeakOk) notes.push(`Measured true peak ${measuredTruePeakDb} dBTP exceeds the ${SERVER_RENDER_TRUE_PEAK_CEILING_DBTP} dBTP ceiling.`);
  const stamp = planStampVerdict(probe.stampedPlanFingerprint, expected.planFingerprint);
  if (stamp.note) notes.push(stamp.note);
  return { ...probe, measuredLufs, measuredTruePeakDb, loudnessWithinTolerance, planStampVerified: stamp.verified, passed: loudnessWithinTolerance !== false && truePeakOk && stamp.verified !== false, notes };
}

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
const FPS = 25;

interface ResolvedSceneMedia {
  sceneIndex: number;
  durationSec: number;
  transitionIn: SceneTransitionType;
  kenBurnsPreset: KenBurnsPreset;
  punchInAtSec: number | null;
  sourceStartSec?: number;
  filePath: string;
  isVideo: boolean;
  /** No footage fits this scene — render a plain matte; the caption is the scene. */
  isTextCard: boolean;
  /** Batch 10B proof card plan when this scene is a buyer-figure receipt. */
  proofCard?: ProofCardPlan;
  /** Batch 11A hook card plan when scene 1 fell to the designed hook card. */
  hookCard?: HookCardPlan;
  /** Batch 11 needs-buyer-input on-frame instruction (text-card scenes only). */
  creatorPlaceholderText?: string;
  /** Vision focal point from sourcing (batch 5C); absent = centre crop. */
  focalPoint?: FocalPoint;
}

/** Batch 87 caps for embedded data:image payloads. */
export const MAX_DATA_IMAGE_BYTES = 12 * 1024 * 1024;
export const MAX_DATA_IMAGE_AGGREGATE_BYTES = 48 * 1024 * 1024;
/** Decoded bytes already written per render temp root (bounded). */
const dataImageBytesByRoot = new Map<string, number>();

function sniffDataImage(bytes: Buffer, declared: string): boolean {
  if (declared === 'png') {
    return bytes.length >= 8
      && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e
      && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a
      && bytes[6] === 0x1a && bytes[7] === 0x0a;
  }
  if (declared === 'jpeg' || declared === 'jpg') {
    return bytes.length >= 3
      && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (declared === 'webp') {
    return bytes.length >= 12
      && bytes.toString('ascii', 0, 4) === 'RIFF'
      && bytes.toString('ascii', 8, 12) === 'WEBP';
  }
  return false;
}

/**
 * Creator-file branch confinement (batch 87): the file must
 * realpath-resolve (symlinks included) to a regular file inside
 * the creator subdir — existsSync alone followed a planted
 * symlink out of the creator tree. Returns the real path.
 */
function confinedCreatorFile(
  creatorId: string, subdir: string, fileName: string,
): string | null {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(fileName)
    || fileName.includes('..') || /[. ]$/.test(fileName)) return null;
  try {
    const dir = path.resolve(DATA_ROOT, creatorId, subdir);
    const realDir = fs.realpathSync(dir);
    const real = fs.realpathSync(path.resolve(dir, fileName));
    if (!real.startsWith(realDir + path.sep)) return null;
    if (!fs.statSync(real).isFile()) return null;
    return real;
  } catch { return null; }
}

export function resolveLocalMediaFile(
  creatorId: string,
  mediaUrl: string | undefined,
  tempDir: string,
  idx: number
): { filePath: string; isVideo: boolean } | null {
  // Batch 87 owner fix (batch86 hunt), worst first: the data:
  // branch previously writeFileSync'd into any safe-shaped
  // tempDir (incl. '/'), following a pre-planted scene-<idx>.png
  // symlink outside tempDir and overwriting existing scene
  // files, with no content sniff. Now: strict base64, decoded
  // bytes sniffed against the declared mime, per-scene and
  // per-root aggregate caps, and the write lands with
  // O_EXCL|O_NOFOLLOW in a fresh mkdtemp subdir this call owns
  // inside a tempDir that must itself realpath-resolve strictly
  // under os.tmpdir(). Any failure returns null, no echo.
  try {
    if (!mediaUrl || typeof mediaUrl !== 'string' || mediaUrl.length > 16_777_216) return null;
    // Batch 82: creatorId joins DATA_ROOT paths — slug only (a ../
    // creator previously escaped the creators root); idx joins the
    // temp filename — integer only.
    if (typeof creatorId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(creatorId)) return null;
    if (!Number.isInteger(idx) || idx < 0 || idx > 100_000) return null;
    if (typeof tempDir !== 'string' || !isSafeLocalStagedPath(tempDir)) return null;

    const branches: Array<{ subdir: string; isVideo: (name: string) => boolean }> = [
      { subdir: 'images', isVideo: () => false },
      {
        subdir: 'videos',
        isVideo: (name) => !name.endsWith('.png') && !name.endsWith('.jpg')
          && !name.endsWith('.webp'),
      },
      // Stock downloads and sourced clips land under media/ (see
      // stockMedia.resolveMediaPath); without this prefix every reel
      // with stock visuals failed server render (live test, 12 Dec 2026).
      {
        subdir: 'media',
        isVideo: (name) => !['.png', '.jpg', '.jpeg', '.webp', '.gif']
          .some((e) => name.endsWith(e)),
      },
      { subdir: 'audio', isVideo: () => false },
    ];
    for (const branch of branches) {
      const prefix = `/api/creators/${creatorId}/${branch.subdir}/`;
      if (!mediaUrl.startsWith(prefix)) continue;
      const fileName = mediaUrl.slice(prefix.length);
      const real = confinedCreatorFile(creatorId, branch.subdir, fileName);
      if (!real) return null;
      return { filePath: real, isVideo: branch.isVideo(fileName.toLowerCase()) };
    }

    // Embedded data:image/... references decode into an owned
    // subdir of the render temp root (see header comment).
    const dataMatch = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/]+={0,2})$/
      .exec(mediaUrl);
    if (!dataMatch) return null;
    const declared = dataMatch[1];
    const b64 = dataMatch[2];
    // Strict base64: canonical length/padding and a re-encode
    // round-trip, so '====' and non-canonical encodings refuse.
    if (b64.length % 4 !== 0) return null;
    const bytes = Buffer.from(b64, 'base64');
    if (bytes.length === 0 || bytes.length > MAX_DATA_IMAGE_BYTES) return null;
    if (bytes.toString('base64') !== b64) return null;
    if (!sniffDataImage(bytes, declared)) return null;

    // Write root: an existing directory strictly under the OS
    // temp dir after realpath (a symlink tempDir pointing out,
    // '/', or any arbitrary directory is refused).
    let realRoot: string;
    let realTmp: string;
    try {
      if (!fs.lstatSync(tempDir).isDirectory()
        && !fs.statSync(tempDir).isDirectory()) return null;
      realRoot = fs.realpathSync(tempDir);
      realTmp = fs.realpathSync(os.tmpdir());
    } catch { return null; }
    if (!realRoot.startsWith(realTmp + path.sep)) return null;

    const already = dataImageBytesByRoot.get(realRoot) ?? 0;
    if (already + bytes.length > MAX_DATA_IMAGE_AGGREGATE_BYTES) return null;

    const ext = declared === 'jpeg' ? 'jpg' : declared;
    const ownedDir = fs.mkdtempSync(path.join(realRoot, 'proofcut-scene-'));
    const tmpImg = path.join(ownedDir, `scene-${idx}.${ext}`);
    let fd: number | undefined;
    try {
      const flags = fs.constants.O_WRONLY | fs.constants.O_CREAT
        | fs.constants.O_EXCL | (fs.constants.O_NOFOLLOW ?? 0);
      fd = fs.openSync(tmpImg, flags, 0o600);
      fs.writeFileSync(fd, bytes);
      fs.closeSync(fd);
      fd = undefined;
    } catch {
      if (fd !== undefined) { try { fs.closeSync(fd); } catch { /* already closed */ } }
      try { fs.rmSync(ownedDir, { recursive: true, force: true }); } catch { /* best effort */ }
      return null;
    }
    if (dataImageBytesByRoot.size >= 128
      && !dataImageBytesByRoot.has(realRoot)) {
      const oldest = dataImageBytesByRoot.keys().next().value;
      if (oldest !== undefined) dataImageBytesByRoot.delete(oldest);
    }
    dataImageBytesByRoot.set(realRoot, already + bytes.length);
    return { filePath: tmpImg, isVideo: false };
  } catch {
    return null;
  }
}

function mapTransitionToFfmpegXfade(t: SceneTransitionType): 'fade' | 'slideleft' | 'smoothleft' {
  switch (t) {
    case 'whip_pan':
      return 'slideleft';
    case 'zoom_cut':
      return 'smoothleft';
    case 'crossfade':
    default:
      return 'fade';
  }
}


/**
 * Focal-biased first crop (batch 5C): after scale-to-cover, crop W:H at
 * an offset that places the vision focal point on its thirds/golden
 * target inside the frame (compositionScore.focalTargetFrac), clamped
 * in-frame via ffmpeg min/max. Without a focal point this is exactly
 * the previous centre crop — centre remains the honest default.
 * Expressions use iw/ih so source dimensions need not be probed.
 */
export function focalCropFilter(W: number, H: number, focal?: FocalPoint | null): string {
  assertDims82(W, H);
  if (!isValidFocalPoint(focal)) return `crop=${W}:${H}`;
  const target = focalTargetFrac(focal);
  const fx = focal.x.toFixed(4);
  const fy = focal.y.toFixed(4);
  const tx = target.x.toFixed(4);
  const ty = target.y.toFixed(4);
  const xExpr = `min(max(iw*${fx}-${W}*${tx},0),iw-${W})`;
  const yExpr = `min(max(ih*${fy}-${H}*${ty},0),ih-${H})`;
  return `crop=${W}:${H}:x='${xExpr}':y='${yExpr}'`;
}

export function buildZoompanFilterForImage(params: {
  preset: KenBurnsPreset;
  clipDurationSec: number;
  punchInAtSec: number | null;
  width?: number;
  height?: number;
  focalPoint?: FocalPoint | null;
}): string {
  const W = params.width ?? SERVER_RENDER_WIDTH;
  const H = params.height ?? SERVER_RENDER_HEIGHT;
  assertDims82(W, H);
  if (!dur82(params.clipDurationSec)) {
    throw new Error('Zoompan clip duration is corrupt/out of bound (withheld)');
  }
  const frames = Math.max(25, Math.round(params.clipDurationSec * FPS));
  const denom = Math.max(1, frames - 1);
  // Batch 8: punch-ins no longer live in the per-scene filters. The
  // unified post-caption punch (buildUnifiedPunchFilter) fires for
  // every scene type; keeping the old zoompan punch here would
  // double-punch image scenes. punchInAtSec stays in the signature
  // for callers, but planScenePunches owns timing now.
  void params.punchInAtSec;

  let zExpr = `1.04+0.14*(on/${denom})`;
  let xExpr = 'iw/2-(iw/zoom/2)';
  let yExpr = 'ih/2-(ih/zoom/2)';

  switch (params.preset) {
    case 'zoom_out_center':
      zExpr = `1.18-0.12*(on/${denom})`;
      break;
    case 'pan_left_to_right':
      zExpr = `1.14`;
      xExpr = `(iw-iw/zoom)*(0.12+0.76*(on/${denom}))`;
      break;
    case 'pan_right_to_left':
      zExpr = `1.14`;
      xExpr = `(iw-iw/zoom)*(0.88-0.76*(on/${denom}))`;
      break;
    case 'zoom_in_top':
      zExpr = `1.06+0.12*(on/${denom})`;
      yExpr = `(ih-ih/zoom)*(0.18+0.22*(on/${denom}))`;
      break;
    case 'zoom_in_bottom':
      zExpr = `1.06+0.12*(on/${denom})`;
      yExpr = `(ih-ih/zoom)*(0.82-0.22*(on/${denom}))`;
      break;
    case 'zoom_in_center':
    default:
      break;
  }

  if (isValidFocalPoint(params.focalPoint)) {
    // Keep the focal point at its thirds/golden target through the
    // zoom instead of drifting to centre; pan presets keep their
    // motion, re-centred on the target and clamped in-frame.
    const target = focalTargetFrac(params.focalPoint);
    const pan = params.preset === 'pan_left_to_right' || params.preset === 'pan_right_to_left';
    const dir = params.preset === 'pan_right_to_left' ? -1 : 1;
    const xFrac = pan
      ? `min(max(${target.x.toFixed(4)}+${(dir * 0.18).toFixed(4)}*((on/${denom})-0.5),0),1)`
      : target.x.toFixed(4);
    xExpr = `(iw-iw/zoom)*(${xFrac})`;
    yExpr = `(ih-ih/zoom)*${target.y.toFixed(4)}`;
  }

  return `scale=${W}:${H}:force_original_aspect_ratio=increase,${focalCropFilter(W, H, params.focalPoint)},setsar=1,zoompan=z='${zExpr}':x='${xExpr}':y='${yExpr}':d=${frames}:s=${W}x${H}:fps=${FPS},format=yuv420p,setsar=1`;
}

export function buildMotionCropForVideo(params: {
  preset: KenBurnsPreset;
  clipDurationSec: number;
  punchInAtSec: number | null;
  width?: number;
  height?: number;
  focalPoint?: FocalPoint | null;
}): string {
  const W = params.width ?? SERVER_RENDER_WIDTH;
  const H = params.height ?? SERVER_RENDER_HEIGHT;
  assertDims82(W, H);
  if (!dur82(params.clipDurationSec)) {
    throw new Error('Motion-crop clip duration is corrupt/out of bound (withheld)');
  }
  const dur = Math.max(1, params.clipDurationSec).toFixed(2);
  // Batch 3 fix: ffmpeg crop w/h expressions are evaluated once at
  // configure time, where `t` is unavailable — the previous animated
  // w/h (iw/(1.04+0.12*(t/dur))) crashed render on video scenes
  // ("Error when evaluating the expression"). Crop size is now fixed
  // per preset; only x/y animate (evaluated per frame, t available).
  // Batch 8: punch-ins are NOT done here (the old code accepted
  // punchInAtSec and silently ignored it, so video scenes never
  // punched). The unified post-caption punch owns interrupts for
  // every scene type; see planScenePunches/buildUnifiedPunchFilter.
  void params.punchInAtSec;
  let zoom = 1.12;
  let xFrac = '0.5';
  let yFrac = '0.5';
  switch (params.preset) {
    case 'zoom_out_center':
      zoom = 1.08;
      break;
    case 'pan_left_to_right':
      xFrac = `(0.15+0.70*(t/${dur}))`;
      break;
    case 'pan_right_to_left':
      xFrac = `(0.85-0.70*(t/${dur}))`;
      break;
    case 'zoom_in_top':
      zoom = 1.1;
      yFrac = `(0.2+0.25*(t/${dur}))`;
      break;
    case 'zoom_in_bottom':
      zoom = 1.1;
      yFrac = `(0.8-0.25*(t/${dur}))`;
      break;
    case 'zoom_in_center':
    default:
      break;
  }
  if (isValidFocalPoint(params.focalPoint)) {
    const target = focalTargetFrac(params.focalPoint);
    const pan = params.preset === 'pan_left_to_right' || params.preset === 'pan_right_to_left';
    const dir = params.preset === 'pan_right_to_left' ? -1 : 1;
    xFrac = pan
      ? `min(max(${target.x.toFixed(4)}+${(dir * 0.18).toFixed(4)}*((t/${dur})-0.5),0),1)`
      : target.x.toFixed(4);
    yFrac = target.y.toFixed(4);
  }
  const wExpr = `iw/${zoom}`;
  const hExpr = `ih/${zoom}`;
  const xExpr = `(iw-(${wExpr}))*${xFrac}`;
  const yExpr = `(ih-(${hExpr}))*${yFrac}`;
  return `fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=increase,${focalCropFilter(W, H, params.focalPoint)},setsar=1,crop=w='${wExpr}':h='${hExpr}':x='${xExpr}':y='${yExpr}',scale=${W}:${H}:flags=bilinear,format=yuv420p,setsar=1`;
}

function escapePathForAssFilter(filePath: string): string {
  return filePath
    .replace(/\\/g, '/')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'");
}


/**
 * Caption backing band for this run/frame, or null when no band should
 * be drawn. Standard runs: band behind the MainCap headline zone.
 * Rapid-list runs: the headline is the accumulating list and the only
 * caption text is the spoken subtitle in the subtitle zone
 * (centre y=1194/1920, batch 19), so the band sits
 * behind that — and is omitted entirely when the karaoke style shows
 * no spoken subtitle (or no scene has a spoken line), instead of
 * floating empty mid-frame (12 Dec 2026 live render defect).
 */
/**
 * Caption-band backing alpha (batch 6). The old cap (0.12-0.30) ignored
 * the brand kit's scrimOpacity (0.35-0.85, default 0.58) and gave white
 * caption text only ~2.3:1 contrast on bright stock — the weak band in
 * batch 5 frames. Floor at MIN_CAPTION_BACKING_ALPHA (>= ~5:1 on bright
 * stock), cap at 0.78 so footage still shows around the text. Band
 * geometry (batch 2 text-hugging size, safe-zone position) unchanged.
 */
export function captionBackingAlpha(scrimOpacity: number): number {
  const raw = Number.isFinite(scrimOpacity) ? scrimOpacity : MIN_CAPTION_BACKING_ALPHA;
  return Math.round(Math.max(MIN_CAPTION_BACKING_ALPHA, Math.min(0.78, raw)) * 100) / 100;
}

export function resolveCaptionBacking(params: {
  run: Pick<ReelRun, 'rapidList' | 'scenes' | 'karaokeStyle'>;
  karaokeStyle?: KaraokeCaptionStyleId;
  brandKit: BrandKit;
  renderW: number;
  renderH: number;
}): { xFrac: number; yFrac: number; wFrac: number; hFrac: number } | null {
  const { run, brandKit } = params;
  const captionSpec =
    KARAOKE_STYLES[params.karaokeStyle ?? run.karaokeStyle ?? brandKit.defaultCaptionStyle];
  if (run.rapidList) {
    const hasSpokenSubtitle =
      captionSpec.showSpokenSubtitle &&
      run.scenes.some((sc) => sc.voiceoverLine?.trim());
    if (!hasSpokenSubtitle) return null;
  }
  return captionLayoutForFrame({
    playResX: params.renderW,
    playResY: params.renderH,
    baseFontSizePx: captionSpec.fontSizePx,
    uppercase: captionSpec.uppercase,
    extraMargin: brandKit.safeZonePreset === 'extra_margin_night',
    captionMode: run.rapidList ? 'rapid_list' : 'standard',
    // Batch 2: size the rapid-list band from the actual spoken text extent
    // (longest line) instead of spanning the whole text column.
    captionText: run.rapidList
      ? run.scenes
          .map((sc) => sc.voiceoverLine?.trim() ?? '')
          .sort((a, b) => b.length - a.length)[0] || undefined
      : undefined,
  }).backing;
}


/** Batch 7: drawbox enabled ONLY inside caption-text windows. */
export function buildCaptionBandFilter(params: {
  inputLabel: string;
  backing: { xFrac: number; yFrac: number; wFrac: number; hFrac: number };
  alpha: string;
  windows: CaptionBandWindow[];
}): string | null {
  // Batch 87: throwing getters fail closed (null, no echo).
  try {
  // Batch 82: label/alpha/backing/windows validated before they
  // template into the filtergraph (alpha/label were raw strings).
  if (!params || !Array.isArray(params.windows) || params.windows.length > 200) return null;
  if (!params.windows.length) return null;
  if (typeof params.inputLabel !== 'string'
    || !/^\[[A-Za-z0-9_]{1,32}\]$/.test(params.inputLabel)) return null;
  const alphaNum = typeof params.alpha === 'string' && /^\d+(?:\.\d+)?$/.test(params.alpha)
    ? Number(params.alpha) : NaN;
  if (!Number.isFinite(alphaNum) || alphaNum < 0 || alphaNum > 1) return null;
  const b = params.backing;
  const frac = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
  if (!b || !frac(b.xFrac) || !frac(b.yFrac) || !frac(b.wFrac) || !frac(b.hFrac)) return null;
  for (const w of params.windows) {
    if (!w || !Number.isFinite(w.startSec) || !Number.isFinite(w.endSec)
      || w.startSec < 0 || w.endSec < w.startSec || w.endSec > 3600) return null;
  }
  const enable = params.windows.map((w)=>`between(t,${w.startSec.toFixed(3)},${w.endSec.toFixed(3)})`).join('+');
  const f82 = (v: number) => String(Math.round(v * 10000) / 10000);
  return `${params.inputLabel}drawbox=x=iw*${f82(b.xFrac)}:y=ih*${f82(b.yFrac)}:w=iw*${f82(b.wFrac)}:h=ih*${f82(b.hFrac)}:color=black@${f82(alphaNum)}:t=fill:enable='${enable}'`;
  } catch { return null; }
}

/**
 * Renders a complete 1080x1920 H.264 MP4 reel on the server using FFmpeg:
 * - Real verified visuals per scene (refuses black screens loudly)
 * - Ken Burns zoompan/crop motion + Zoom Punch-In on key lines
 * - Scene transitions via xfade (`fade`, `slideleft`, `smoothleft`)
 * - All 18 Knowledge Book caption animations via libass (`ass=`), over a
 *   caption-band backing only (no full-frame black scrim)
 * - Voiceover + ducked music via amix, loudnorm to -14 LUFS / -1 dBTP
 * - Post-render probe QA (dims/codec/duration/audio/measured LUFS)
 */
export async function renderRunToServerMp4(params: {
  workspace: CreatorWorkspace;
  run: ReelRun;
  includeMusic?: boolean;
  karaokeStyle?: KaraokeCaptionStyleId;
  captionAnimationOverride?: CaptionAnimationStyleId;
  transitionOverride?: SceneTransitionType;
  /** Export preset frame size. Default 1080x1920 vertical. */
  width?: number;
  height?: number;
  /**
   * Batch 31: overlay/zoom/speed render plan, dry-consumed in the
   * pre-render gate. Supply planInput to recompute (required in
   * agency); a supplied plan is cross-checked against the recompute.
   * Absent = legacy render, batch31RenderPlan null (plan unmeasured,
   * disclosed — never a silent plan pass).
   */
  renderPlanInput?: RenderPlanInput;
  renderPlan?: unknown;
  renderPlanMode?: RenderPlanMode;
  /**
   * Batch 32: caption/beat/LUT pre-render gate (guardedPreRenderPlan
   * via preRenderGateForRun) runs on every render before encoding.
   * lutPresetId/cubePath are the buyer's chosen look when supplied;
   * absent = neutral disclosed. preRenderMode defaults personal:
   * corrupt plans block both modes, unmeasured captions block
   * agency / warn disclosed in personal.
   */
  lutPresetId?: string | null;
  cubePath?: string | null;
  preRenderMode?: 'personal' | 'agency';
  /**
   * Batch 34: seam renderer apply. Absent = advisory only (batch33
   * disclosure stands, nothing spliced). Supplied = dry-verified
   * plan; instructions splice ONLY with approved:true and an
   * expectedFingerprint matching seamRenderFingerprint(run.scenes
   * mapped to SeamScene). Unavailable seams are disclosed in QA
   * notes, never silently fixed.
   */
  seamApply?: {
    approved?: boolean;
    expectedFingerprint?: string;
    coverAssetIds?: Record<number, string>;
  };
  /**
   * Format-seam splice (15 Dec 2026): approved format treatment
   * (pip/wall/depth/manga/relight/sorted-bars) over the placement
   * window (opening/scene/range/full reel, caption-safe ASS).
   * Absent = no format treatment. Supplied = selection
   * (override > plan > niche/goal auto), approval gate and plan
   * gate run before encoding; plan fail / unapproved blocks.
   */
  formatSeam?: FormatSeamRequest;
}): Promise<{
  mediaUrl: string;
  filename: string;
  sizeBytes: number;
  totalDurationSec: number;
  transitionsUsed: SceneTransitionType[];
  /** Batch 3 transition presets actually rendered at seams. */
  presetsUsed: string[];
  captionAnimationDefault: CaptionAnimationStyleId;
  format: 'mp4';
  width: number;
  height: number;
  loopBlendSec: number;
  editPlanExecution: EditPlanExecutionReport;
  qa: ServerRenderQa;
  /** Pre-mix loudnorm measurement of each audio source; null = absent/unmeasurable. */
  sourceLoudness: { voice: LoudnessResult; music: LoudnessResult };
  /** Batch 8: global-timeline seconds the unified punch fires (all scene types). */
  punchTimesSec: number[];
  /** Batch 9: text-card scenes rendered with the designed treatment + beat plan. */
  textCardTreatment: Array<{ sceneIndex: number; durationSec: number; beatTimesSec: number[]; maxStaticGapSec: number }>;
  /** Batch 10B: proof-card scenes rendered (buyer figures verbatim). */
  proofCardTreatment: Array<{ sceneIndex: number; figures: string[]; comparable: boolean }>;
  /** Batch 11A: hook-card scenes rendered (hook verbatim, no footage). */
  hookCardTreatment: Array<{ sceneIndex: number; hookText: string; stakeFigure: string | null; reason: string }>;
  /**
   * Batch 9: registered on-camera/screen-proof creator material that
   * this run does not use while stock/text-card scenes remain. Render
   * never swaps visuals (approval + export manifest are sealed from
   * the run's referenced assets before encoding); the fix is a
   * re-run through the creator lane, disclosed here and in QA notes.
   */
  unusedCreatorMaterial: string[];
  /** Batch 8: final-mix LUFS centring correction actually applied. */
  loudnessCorrection: {
    passes: number;
    gainsDb: number[];
    beforeLufs: number | null;
    afterLufs: number | null;
    note: string;
  };
  /** Batch 18A: plan fingerprint stamped into the artefact metadata. */
  planFingerprint: string;
  /**
   * Batch 31: dry render-plan consumption (gate + manifest seal
   * shape) when a plan/input was supplied; null when none was —
   * plan unmeasured, fragments not encoder-spliced either way.
   */
  batch31RenderPlan: RenderPlanConsumption | null;
  /** Batch 32: caption/beat/LUT pre-render gate result (always run). */
  batch32PreRender: PreRenderGateResult;
  /**
   * Batch 32: rendered-composite night read over the finished file
   * (captions/scrim/cards/grade in pixels). Unmeasured/partial
   * never passes; provenance record persists via the route.
   */
  batch32CompositeNight: CompositeNightResult;
  /** Batch 34: seam apply result when seamApply was supplied; null = advisory only. */
  seamRenderApply: SeamRenderApplyResult | null;
  /** Format-seam splice result when formatSeam supplied; null = none requested. */
  formatSeam: FormatSeamSplicePlan | null;
}> {
  const { workspace, run } = params;
  // Batch 31 pre-render gate: a supplied overlay/zoom/speed plan is
  // recomputed/cross-checked BEFORE any encoding work; a blocked or
  // agency-unrecomputed plan refuses the render (409 shape).
  const batch31RenderPlan = params.renderPlanInput !== undefined || params.renderPlan !== undefined
    ? consumeRenderPlanDry({
        plan: params.renderPlan, input: params.renderPlanInput, mode: params.renderPlanMode,
      })
    : null;
  if (batch31RenderPlan && !batch31RenderPlan.allowed) {
    throw new Error(
      `Pre-render gate refused this render (409): ${batch31RenderPlan.blocks.join(' ')} ` +
      'Fix the overlay/zoom/speed plan or supply its input for recompute; nothing was encoded.',
    );
  }
  // Batch 32 pre-render gate: caption QC + beat grid + LUT guard
  // (guardedPreRenderPlan) over this run's recorded scenes/music/
  // pacing and the chosen look, BEFORE any encoding work. Corrupt
  // plans refuse both modes; unmeasured captions refuse agency and
  // warn disclosed in personal; absent tempo/look read unmeasured
  // by name, never as passes. The guarded LUT filter is spliced
  // into the filtergraph below; beat cuts are gated/disclosed only
  // (approved scene boundaries unchanged).
  const batch32PreRender = preRenderGateForRun({
    scenes: run.scenes ?? [],
    rapidList: Boolean(run.rapidList),
    music: run.musicTrack
      ? { bpm: run.musicTrack.bpm, beatTimestampsSec: run.musicTrack.beatTimestampsSec ?? run.beatTimestampsSec }
      : run.beatTimestampsSec?.length
        ? { beatTimestampsSec: run.beatTimestampsSec }
        : null,
    targetPacingSec: run.targetPacingSec ?? null,
    lutPresetId: params.lutPresetId ?? null,
    cubePath: params.cubePath ?? null,
    mode: params.preRenderMode ?? 'personal',
  });
  if (!batch32PreRender.allowed) {
    throw new Error(
      `Pre-render gate refused this render (409): ${batch32PreRender.blocks.join(' ')} ` +
      'Fix the caption/beat/LUT plan; nothing was encoded.',
    );
  }
  // Format-seam gate: selection + approval + plan fail BEFORE any
  // encoding work. Asset count from supplied ids (files resolved
  // and re-checked at splice time below); total from scene sum.
  const formatAssetIds = Array.isArray(params.formatSeam?.assetIds)
    ? params.formatSeam.assetIds.filter((v) => typeof v === 'string').slice(0, 8)
    : [];
  const formatSeamGate: FormatSeamSplicePlan | null = params.formatSeam
    ? planFormatSeamSplice(params.formatSeam, {
        inputOffset: 0,
        totalDurationSec: (run.scenes ?? []).reduce(
          (a, sc) => a + (typeof sc.durationSec === 'number' && Number.isFinite(sc.durationSec) ? sc.durationSec : 0), 0) || 0,
        assetCount: formatAssetIds.length,
        sceneDurationsSec: (run.scenes ?? []).map((sc) => sc.durationSec),
      })
    : null;
  if (formatSeamGate && formatSeamGate.blocks.length) {
    throw new Error(
      `Format-seam gate refused this render (409): ${formatSeamGate.blocks.join(' ')}`,
    );
  }
  const renderW = params.width ?? SERVER_RENDER_WIDTH;
  const renderH = params.height ?? SERVER_RENDER_HEIGHT;
  assertDims82(renderW, renderH);
  // Batch 18A: fingerprint of the exact plan being rendered,
  // stamped into the MP4 metadata below and verified by probe QA.
  // Batch 32: a spliced LUT look is part of the rendered plan, so
  // it is bound into the stamp (preset id is guard-validated).
  // Variant material (LUT/seam/format) folds into the hash via
  // canonicalPlanFingerprint so the stamp always keeps the
  // canonical rpf-<32 hex> shape QA verifies (20 Dec panel:
  // verbatim suffixes read as malformed/missing downstream).
  const planFingerprint = canonicalPlanFingerprint(
    renderPlanFingerprint({
      run,
      width: renderW,
      height: renderH,
      includeMusic: params.includeMusic,
      karaokeStyle: params.karaokeStyle,
      captionAnimationOverride: params.captionAnimationOverride,
      transitionOverride: params.transitionOverride,
    }),
    [
      ...(batch32PreRender.lutFilterToApply
        ? [`lut-${batch32PreRender.lutPresetId}`] : []),
      ...(params.seamApply?.approved
        ? [`seam-${seamRenderFingerprint((run.scenes ?? []).map((sc) => ({
            durationSec: sc.durationSec,
            visualSourceType: sc.visualSourceType,
            soundCue: sc.soundCue,
            voiceoverLine: sc.voiceoverLine,
          })))}`]
        : []),
      ...(formatSeamGate?.applied
        ? [`fmt-${formatSeamGate.format}-${formatSeamGate.fingerprint}`] : []),
    ],
  );
  const editPlanExecution = planEditPlanRenderExecution(run);
  if (!run.scenes || run.scenes.length === 0) {
    throw new Error('Cannot render MP4: this run has 0 scenes.');
  }
  if (run.scenes.length > 200) {
    throw new Error('Cannot render MP4: scene count exceeds the disclosed 200-scene cap.');
  }
  // Batch 82: run.id joins the temp-dir prefix and MP4 metadata —
  // slug-sanitised for paths, screened for metadata echo.
  const safeRunId = typeof run.id === 'string'
    ? run.id.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 64) || 'run' : 'run';
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), `proofcut-${safeRunId}-`));
  try {
    const resolvedScenes: ResolvedSceneMedia[] = run.scenes.map((sc, idx) => {
      // Text-card scenes carry no file by design: the caption itself is the scene.
      // They render on a plain matte (lavfi color input) instead of failing loudly.
      const proofPlan = (sc.visualSourceType === 'proof_card' || sc.fallbackRung === 'proof_card')
        && sc.proofCard?.lines?.length ? sc.proofCard : undefined;
      // Batch 11A: hook-card plan rides on the scene (text_card
      // markers + plan). A scene with no valid plan renders as a
      // plain text card — never invented hook text.
      const hookPlan = !proofPlan && isHookCardScene(sc as { hookCard?: HookCardPlan })
        ? (sc as unknown as { hookCard: HookCardPlan }).hookCard
        : undefined;
      if (proofPlan || hookPlan || isTextCardScene(sc)
        || sc.visualSourceType === 'proof_card' || sc.fallbackRung === 'proof_card') {
        return {
          sceneIndex: idx,
          durationSec: dur82(sc.durationSec, 120) ? Math.max(0.8, sc.durationSec) : (() => { throw new Error('Scene duration is corrupt/out of bound (withheld); render refused.'); })(), // floor below fastest measured pacing (1.2-1.4s/shot) so learned pacing survives render
          transitionIn:
            params.transitionOverride ?? editPlanExecution.transitionBySceneIndex[idx] ?? sc.transitionIn ?? run.recipe?.edit.transitionSet[0] ?? 'crossfade',
          kenBurnsPreset: editPlanExecution.kenBurnsBySceneIndex[idx] ?? sc.kenBurnsPreset ?? 'zoom_in_center',
          // Batch 8: text cards keep their punch — the unified
          // post-caption punch makes it visible on the caption/list
          // text. (Was nulled here, so text cards never interrupted.)
          punchInAtSec: typeof sc.punchInAtSec === 'number' ? sc.punchInAtSec : null,
          filePath: '',
          isVideo: false,
          // A proof/hook scene without a valid plan (old/corrupt run)
          // renders as a plain text card — never invented figures.
          isTextCard: !proofPlan && !hookPlan,
          proofCard: proofPlan,
          hookCard: hookPlan,
          creatorPlaceholderText: !proofPlan && !hookPlan ? sc.creatorPlaceholder?.onFrameText : undefined,
        };
      }

      const boundAsset = sc.visualAssetId
        ? workspace.materials.find((m) => m.id === sc.visualAssetId)
        : undefined;
      const found = resolveLocalMediaFile(
        workspace.id,
        boundAsset?.mediaUrl,
        tempDir,
        idx
      );

      if (!found) {
        throw new Error(
          `Scene ${sc.sceneNumber} is missing a verified visual file on disk. Server render refuses to output a black screen.`
        );
      }

      return {
        sceneIndex: idx,
        durationSec: dur82(sc.durationSec, 120) ? Math.max(0.8, sc.durationSec) : (() => { throw new Error('Scene duration is corrupt/out of bound (withheld); render refused.'); })(), // floor below fastest measured pacing (1.2-1.4s/shot) so learned pacing survives render
        transitionIn:
          params.transitionOverride ?? editPlanExecution.transitionBySceneIndex[idx] ?? sc.transitionIn ?? run.recipe?.edit.transitionSet[0] ?? 'crossfade',
        kenBurnsPreset: editPlanExecution.kenBurnsBySceneIndex[idx] ?? sc.kenBurnsPreset ?? 'zoom_in_center',
        punchInAtSec: typeof sc.punchInAtSec === 'number' ? sc.punchInAtSec : null,
        sourceStartSec: typeof sc.sourceStartSec === 'number'
          && Number.isFinite(sc.sourceStartSec) && sc.sourceStartSec > 0
          && sc.sourceStartSec <= 86_400 ? sc.sourceStartSec : undefined,
        // Vision focal point attached at sourcing (batch 5C). Read
        // defensively: older runs have none and centre-crop.
        focalPoint: isValidFocalPoint((sc as { focalPoint?: unknown }).focalPoint)
          ? (sc as unknown as { focalPoint: FocalPoint }).focalPoint
          : undefined,
        filePath: found.filePath,
        isVideo: found.isVideo,
        isTextCard: false,
      };
    });

    const totalDurationSec =
      Math.round(resolvedScenes.reduce((acc, s) => acc + s.durationSec, 0) * 100) / 100;
    if (!Number.isFinite(totalDurationSec) || totalDurationSec <= 0 || totalDurationSec > 600) {
      throw new Error('Total render duration is corrupt/out of bound (withheld); render refused.');
    }
    const loopPlan = planSeamlessLoop(run, totalDurationSec, resolvedScenes.length);
    editPlanExecution.loopBlendSec = loopPlan.blendSec;

    // 1. Write ASS subtitle file encoding all 18 Knowledge Book caption animations
    const brandKit: BrandKit = sanitizeBrandKit(
      run.brandKitSnapshot ?? workspace.brandKit,
      createDefaultBrandKit()
    );
    const assContent = buildAssSubtitleForRun({
      run,
      karaokeStyle: params.karaokeStyle,
      captionAnimationOverride: params.captionAnimationOverride ?? editPlanExecution.captionAnimation,
      brandKit,
      totalDurationSec,
      playResX: renderW,
      playResY: renderH,
      // Batch 18A: persisted STT word marks drive karaoke on
      // re-render after save/load (sanitized; scene-filtered in
      // assBuilder).
      wordMarks: sanitizeEarsWordMarks(run.eyesAndEars?.wordMarks),
    });
    // Batch 10B: proof-card text layer appended to the caption ASS
    // (paper/bars are drawbox in the scene filter, same geometry).
    let proofAss = '';
    {
      let cursor = 0;
      const events: string[] = [];
      resolvedScenes.forEach((sc) => {
        const start = cursor;
        cursor += sc.durationSec;
        if (sc.proofCard) {
          events.push(...buildProofCardAssEvents({
            plan: sc.proofCard,
            startSec: start,
            endSec: cursor,
            width: renderW,
            height: renderH,
            placement: run.rapidList ? 'lower' : 'upper',
          }));
        }
        if (sc.hookCard) {
          events.push(...buildHookCardAssEvents({
            plan: sc.hookCard,
            startSec: start,
            endSec: cursor,
            width: renderW,
            height: renderH,
          }));
        }
        if (sc.creatorPlaceholderText) {
          // Plain instruction on the matte — exact shot to film,
          // nothing invented. Small, in the card zone above the caption.
          // Batch 13A: wrap with REAL newlines (shared with preview);
          // escapeAssText converts them to ASS \N. Inserting a literal
          // \N here first got its backslash doubled by escapeAssText
          // and rendered as visible "\N" on frame.
          const wrapped = wrapCreatorPlaceholderText(sc.creatorPlaceholderText);
          // Batch 19: geometry from the shared preview state
          // (card zone inside the cover∩safe box, fitted type) so
          // export and preview cannot drift.
          const ph = creatorPlaceholderPreviewState({
            text: sc.creatorPlaceholderText,
            width: renderW,
            height: renderH,
          });
          events.push(`Dialogue: 2,${formatAssTimestamp(start)},${formatAssTimestamp(cursor)},MainCap,,0,0,0,,{\\an2\\pos(${ph.centreX},${ph.bottomY})\\fs${ph.fontPx}}${escapeAssText(wrapped)}`);
        }
      });
      if (events.length) proofAss = `\n${events.join('\n')}\n`;
    }
    const assPath = path.join(tempDir, 'captions.ass');
    fs.writeFileSync(assPath, assContent + proofAss, 'utf8');

    // 2. Write optional voice WAV & resolve optional music file
    let voicePath: string | null = null;
    if (run.audioWavBase64 && run.audioWavBase64.length > 80
      && run.audioWavBase64.length <= 64 * 1024 * 1024) {
      voicePath = path.join(tempDir, 'voice.wav');
      fs.writeFileSync(voicePath, Buffer.from(run.audioWavBase64, 'base64'));
    }

    // Batch 34: seam render apply (dry-verified; splices only when
    // approved + fingerprint-matched). Voice is one continuous WAV,
    // so hasVoiceTrack is the J/L premise. Cover assets resolve to
    // local files here; an approved cover that cannot resolve
    // refuses the render rather than silently not covering.
    const seamRenderApply: SeamRenderApplyResult | null = params.seamApply
      ? planSeamRenderApply({
          scenes: run.scenes.map((sc) => ({
            durationSec: sc.durationSec,
            visualSourceType: sc.visualSourceType,
            soundCue: sc.soundCue,
            voiceoverLine: sc.voiceoverLine,
          })),
          approved: params.seamApply.approved,
          expectedFingerprint: params.seamApply.expectedFingerprint,
          hasVoiceTrack: Boolean(voicePath),
          coverAssetIds: params.seamApply.coverAssetIds,
        })
      : null;
    const seamCoverFiles = (seamRenderApply?.instructionsToApply ?? [])
      .filter((ins) => ins.kind === 'cover_overlay')
      .map((ins) => {
        const mat = workspace.materials.find((m) => m.id === ins.coverAssetId);
        const found = resolveLocalMediaFile(workspace.id, mat?.mediaUrl, tempDir, 900 + ins.seamIndex);
        if (!found) {
          throw new Error(
            `Seam ${ins.seamIndex} cover asset has no verified local file (id withheld) — ` +
            'refusing to render an approved seam cover that cannot be applied.',
          );
        }
        return { instruction: ins, ...found };
      });

    let musicPath: string | null = null;
    if (params.includeMusic !== false && run.licensedMusicAssetId) {
      const mat = workspace.materials.find((m) => m.id === run.licensedMusicAssetId);
      const resolvedMusic = resolveLocalMediaFile(workspace.id, mat?.mediaUrl, tempDir, 99);
      if (resolvedMusic) {
        musicPath = resolvedMusic.filePath;
      }
    }

    // Rapid Numbered List card overlays: one top-strip card image per
    // point, swapped on the point's window. Missing files skip that card
    // (scene visual remains) — never a black box, never a failed render.
    const cardOverlays: { filePath: string; startSec: number; endSec: number }[] = [];
    if (run.rapidList) {
      let cardCursor = 0;
      run.scenes.forEach((sc, idx) => {
        const startSec = cardCursor;
        cardCursor += resolvedScenes[idx]?.durationSec ?? sc.durationSec;
        const point = run.rapidList!.points[idx];
        if (!point?.cardAssetId || point.kind === 'cta') return;
        const asset = workspace.materials.find((m) => m.id === point.cardAssetId);
        const filePath = asset ? resolveMediaPath(workspace.id, asset.mediaUrl) : null;
        if (filePath && fs.existsSync(filePath)) {
          cardOverlays.push({ filePath, startSec, endSec: cardCursor });
        }
      });
    }

    // Measure each audio source before the mix (voiced/music path):
    // honest nulls when a source is absent or near-silent.
    const sourceLoudness = {
      voice: await measureLoudnessWithFfmpegAsync(voicePath, 'voiceover'),
      music: await measureLoudnessWithFfmpegAsync(musicPath, 'music'),
    };

    // Batch 7 premix measurement for two-pass master chain.
    let masterAudioChain = buildMasterAudioChain();
    if (voicePath || musicPath) {
      try {
        const premixPath = path.join(tempDir, 'premix.wav');
        const premixArgs: string[] = ['-y','-v','error'];
        const parts: string[] = [];
        let idx = 0;
        if (voicePath) { premixArgs.push('-i', voicePath); parts.push(`[${idx++}:a]aresample=48000,volume=1.0[av]`); }
        if (musicPath) { premixArgs.push('-stream_loop','-1','-t',String(totalDurationSec+0.5),'-i',musicPath); parts.push(`[${idx++}:a]aresample=48000,volume=${computeMusicDuckingGain(Boolean(voicePath))}[am]`); }
        const mix = voicePath && musicPath
          ? `[av][am]amix=inputs=2:duration=longest:dropout_transition=1,apad,atrim=end=${totalDurationSec}[aout]`
          : `${voicePath ? '[av]' : '[am]'}apad,atrim=end=${totalDurationSec}[aout]`;
        premixArgs.push('-filter_complex', [...parts, mix].join(';'), '-map','[aout]','-ar','48000', premixPath);
        await execFileAsync('ffmpeg', premixArgs, { timeout: 60_000 });
        // Measure at the apply target (-15 centre) so loudnorm's
        // measured_thresh/offset describe the pass that will run.
        const premix = await measureLoudnessWithFfmpegAsync(premixPath, 'premix', SERVER_RENDER_CENTRE_LUFS);
        if (premix.measurement) masterAudioChain = buildMasterAudioChain(premix.measurement);
      } catch {
        // Single-pass chain stands; QA still measures the rendered file.
      }
    }

    // 3. Build FFmpeg inputs + complex filtergraph
    const ffmpegArgs: string[] = ['-y', '-v', 'error'];
    const clipPaddedDurations: number[] = resolvedScenes.map((sc, i) => {
      const nextOverlap =
        i < resolvedScenes.length - 1
          ? (seamRenderApply?.xfadeDurationBySeam[i + 1]
            ?? getTransitionDurationSec(resolvedScenes[i + 1].transitionIn))
          : 0;
      const loopPad = i === resolvedScenes.length - 1 ? loopPlan.blendSec : 0;
      return Math.round((sc.durationSec + nextOverlap + loopPad) * 1000) / 1000;
    });

    resolvedScenes.forEach((sc, i) => {
      const clipDur = clipPaddedDurations[i];
      if (sc.isTextCard || sc.proofCard || sc.hookCard) {
        // Batch 9: warm charcoal matte (not pure black — night comfort),
        // designed panel/rule treatment in buildTextCardFilter below.
        ffmpegArgs.push('-f', 'lavfi', '-t', String(clipDur), '-i', `color=c=${ffmpegColor(TEXT_CARD_MATTE_HEX)}:s=${renderW}x${renderH}:r=${FPS}`);
      } else if (sc.isVideo) {
        ffmpegArgs.push(...(sc.sourceStartSec ? ['-ss', String(sc.sourceStartSec)] : []), '-stream_loop', '-1', '-t', String(clipDur), '-i', sc.filePath);
      } else {
        ffmpegArgs.push('-loop', '1', '-t', String(clipDur), '-i', sc.filePath);
      }
    });

    const voiceInputIdx = voicePath ? resolvedScenes.length : -1;
    if (voicePath) {
      ffmpegArgs.push('-i', voicePath);
    }
    const musicInputIdx = musicPath
      ? resolvedScenes.length + (voicePath ? 1 : 0)
      : -1;
    if (musicPath) {
      ffmpegArgs.push('-stream_loop', '-1', '-t', String(totalDurationSec + 0.5), '-i', musicPath);
    }
    const cardInputStartIdx =
      resolvedScenes.length + (voicePath ? 1 : 0) + (musicPath ? 1 : 0);
    cardOverlays.forEach((card) => {
      ffmpegArgs.push('-loop', '1', '-t', String(totalDurationSec + 0.5), '-i', card.filePath);
    });
    // Batch 34: seam cover inputs follow card inputs.
    const seamCoverInputStartIdx = cardInputStartIdx + cardOverlays.length;
    seamCoverFiles.forEach((cover) => {
      if (cover.isVideo) {
        ffmpegArgs.push('-stream_loop', '-1', '-t', String(totalDurationSec + 0.5), '-i', cover.filePath);
      } else {
        ffmpegArgs.push('-loop', '1', '-t', String(totalDurationSec + 0.5), '-i', cover.filePath);
      }
    });

    // Format-seam inputs follow seam covers. Re-plan with the real
    // input offset + exact total; fingerprint must match the gate
    // plan bound into the artefact stamp.
    const formatInputStartIdx = seamCoverInputStartIdx + seamCoverFiles.length;
    const formatSeam: FormatSeamSplicePlan | null = params.formatSeam
      ? planFormatSeamSplice(params.formatSeam, {
          inputOffset: formatInputStartIdx,
          totalDurationSec,
          assetCount: formatAssetIds.length,
          sceneDurationsSec: resolvedScenes.map((sc) => sc.durationSec),
        })
      : null;
    if (formatSeam && formatSeam.blocks.length) {
      throw new Error(
        `Format-seam gate refused this render (409): ${formatSeam.blocks.join(' ')}`,
      );
    }
    if (formatSeam?.applied
      && formatSeam.fingerprint !== formatSeamGate?.fingerprint) {
      throw new Error('Format-seam plan changed between gate and splice (withheld); render refused.');
    }
    if (formatSeam?.applied) {
      const sceneFile = (i: number) => {
        const sc = resolvedScenes[Math.min(i, resolvedScenes.length - 1)];
        return sc && sc.filePath
          ? { filePath: sc.filePath, isVideo: sc.isVideo }
          : null;
      };
      const inputs: Array<{ filePath: string; isVideo: boolean } | null> =
        formatSeam.format === 'pip_zoom_photo' || formatSeam.format === 'manga_panel'
          ? formatAssetIds.map((id, i) => {
              const mat = workspace.materials.find((m) => m.id === id);
              return resolveLocalMediaFile(workspace.id, mat?.mediaUrl, tempDir, 950 + i);
            })
          : formatSeam.format === 'depth_transition'
            ? [sceneFile(formatSeam.startSceneIndex),
               sceneFile(formatSeam.startSceneIndex + 1)]
            : formatSeam.format === 'sorted_bar_reveal'
              ? []
              : [sceneFile(formatSeam.startSceneIndex)];
      if (inputs.length !== formatSeam.inputCount
        || inputs.some((f) => formatSeam.format !== 'diegetic_wall_text'
          && formatSeam.format !== 'relight_pass'
          && formatSeam.format !== 'depth_transition' && !f)) {
        throw new Error(
          'Format-seam input asset has no verified local file (id withheld) — refusing to render an approved format that cannot be applied.',
        );
      }
      inputs.forEach((f) => {
        const dur = String(formatSeam.durationSec + 0.5);
        if (!f) {
          ffmpegArgs.push('-f', 'lavfi', '-t', dur, '-i',
            `color=c=${ffmpegColor(TEXT_CARD_MATTE_HEX)}:s=1080x1920:r=30`);
        } else if (f.isVideo) {
          ffmpegArgs.push('-stream_loop', '-1', '-t', dur, '-i', f.filePath);
        } else {
          ffmpegArgs.push('-loop', '1', '-t', dur, '-i', f.filePath);
        }
      });
    }
    const formatAssPath = formatSeam?.applied && formatSeam.assDocument
      ? path.join(tempDir, 'format.ass') : null;
    if (formatAssPath && formatSeam?.assDocument) {
      fs.writeFileSync(formatAssPath, formatSeam.assDocument, 'utf8');
    }

    const filterParts: string[] = [];
    resolvedScenes.forEach((sc, i) => {
      const clipDur = clipPaddedDurations[i];
      const vFilter = sc.proofCard
        ? buildProofCardFilter({ width: renderW, height: renderH, durationSec: sc.durationSec, plan: sc.proofCard, placement: run.rapidList ? 'lower' : 'upper' })
        : sc.hookCard
        ? buildHookCardFilter({ width: renderW, height: renderH, durationSec: sc.durationSec, plan: sc.hookCard })
        : sc.isTextCard
        ? buildTextCardFilter({ width: renderW, height: renderH, durationSec: sc.durationSec })
        : sc.isVideo
        ? buildMotionCropForVideo({
            preset: sc.kenBurnsPreset,
            clipDurationSec: clipDur,
            punchInAtSec: sc.punchInAtSec,
            width: renderW, height: renderH,
            focalPoint: sc.focalPoint,
          })
        : buildZoompanFilterForImage({
            preset: sc.kenBurnsPreset,
            clipDurationSec: clipDur,
            punchInAtSec: sc.punchInAtSec,
            width: renderW, height: renderH,
            focalPoint: sc.focalPoint,
          });
      filterParts.push(`[${i}:v]${vFilter}[v${i}]`);
    });

    let currentVLabel = '[v0]';
    if (loopPlan.enabled) {
      // Reserve the opening frames to blend back into at the end.
      filterParts.push(`[v0]split=2[v0main][v0loop]`);
      filterParts.push(`[v0loop]trim=start=0:end=${loopPlan.blendSec.toFixed(3)},setpts=PTS-STARTPTS[vloop]`);
      currentVLabel = '[v0main]';
    }
    let offsetCursor = resolvedScenes[0].durationSec;
    const transitionsUsed: SceneTransitionType[] = [];
    const presetsUsed: string[] = [];

    for (let i = 1; i < resolvedScenes.length; i++) {
      const tr = resolvedScenes[i].transitionIn;
      transitionsUsed.push(tr);
      // Batch 34: approved seam instruction overrides this seam's
      // xfade duration + forces fade (J/L visual cover window).
      const seamOverrideDur = seamRenderApply?.xfadeDurationBySeam[i];
      const transDur = seamOverrideDur ?? getTransitionDurationSec(tr);
      const xfadeName = seamOverrideDur !== undefined ? 'fade' : mapTransitionToFfmpegXfade(tr);
      const outLabel = `[vx${i}]`;
      // Batch 3 preset seams (guarded): inkblot match cut only where the
      // two scenes share a concrete noun (matched-subject proxy; no
      // segmentation, unmatched pairs would morph) and the preset
      // duration equals the padded overlap, so timing geometry is exact.
      // Any builder failure falls back to the plain xfade, disclosed via
      // presetsUsed absence. Batch 4: slow-shutter swipe wired at
      // whip_pan seams — blur window (3–6 frames) decoupled from the
      // xfade duration, which equals the padded whip overlap exactly,
      // so captions cannot drift.
      const prevNouns = new Set((run.scenes[i - 1]?.concreteNouns ?? []).map((n) => n.toLowerCase()));
      const sharedNoun = (run.scenes[i]?.concreteNouns ?? []).some((n) => prevNouns.has(n.toLowerCase()));
      let presetApplied = false;
      if (seamOverrideDur === undefined && tr === 'crossfade' && sharedNoun && transDur >= 0.3 && transDur <= 1.2) {
        try {
          const built = inkblotMatchCut({
            inputLabels: [currentVLabel, `v${i}`],
            offsetSec: offsetCursor,
            durationSec: transDur,
            outputLabel: `vx${i}`,
          });
          filterParts.push(built.filterComplex);
          presetsUsed.push(`inkblot_match_cut@scene${i + 1}`);
          presetApplied = true;
        } catch {
          presetApplied = false;
        }
      }
      if (!presetApplied && seamOverrideDur === undefined && tr === 'whip_pan') {
        try {
          const built = slowShutterSwipe({
            inputLabels: [currentVLabel, `v${i}`],
            offsetSec: offsetCursor,
            width: renderW,
            height: renderH,
            fps: FPS,
            blurFrames: 5,
            durationSec: transDur,
            outputLabel: `vx${i}`,
          });
          filterParts.push(built.filterComplex);
          presetsUsed.push(`slow_shutter_swipe@scene${i + 1}`);
          presetApplied = true;
        } catch {
          presetApplied = false;
        }
      }
      if (!presetApplied) {
        filterParts.push(
          `${currentVLabel}[v${i}]xfade=transition=${xfadeName}:duration=${transDur.toFixed(3)}:offset=${offsetCursor.toFixed(3)}${outLabel}`
        );
      }
      currentVLabel = outLabel;
      offsetCursor += resolvedScenes[i].durationSec;
    }

    // Batch 3 flash-pop accent at the payoff seam (final scene start):
    // single-stream exposure spike, no timing geometry change, inside
    // the flash-density guard (one pop). Synced to the BGM drop/payoff.
    if (resolvedScenes.length >= 3) {
      try {
        const payoffAt = resolvedScenes.slice(0, -1).reduce((a, s) => a + s.durationSec, 0);
        const built = flashPop({ inputLabel: currentVLabel, atSec: payoffAt, outputLabel: 'vflashpop' });
        filterParts.push(built.filterComplex);
        currentVLabel = '[vflashpop]';
        presetsUsed.push('flash_pop@payoff');
      } catch {
        // Guarded: accent is optional, render continues without it.
      }
    }

    if (loopPlan.enabled) {
      filterParts.push(
        `${currentVLabel}[vloop]xfade=transition=fade:duration=${loopPlan.blendSec.toFixed(3)}:offset=${loopPlan.offsetSec.toFixed(3)}[vlooped]`
      );
      currentVLabel = '[vlooped]';
      transitionsUsed.push('crossfade');
    }

    // Batch 34: approved seam cover overlays (needs_cover seams with
    // a supplied asset), full-frame over the boundary window,
    // before captions so caption ink stays as authored.
    seamCoverFiles.forEach((cover, coverIdx) => {
      const ins = cover.instruction;
      filterParts.push(
        `[${seamCoverInputStartIdx + coverIdx}:v]scale=${renderW}:${renderH}:force_original_aspect_ratio=increase,crop=${renderW}:${renderH},setsar=1[seamcover${ins.seamIndex}]`
      );
      const outLabel = `[vseam${ins.seamIndex}]`;
      filterParts.push(
        `${currentVLabel}[seamcover${ins.seamIndex}]overlay=x=0:y=0:enable='between(t,${(ins.overlayStartSec ?? 0).toFixed(3)},${(ins.overlayEndSec ?? 0).toFixed(3)})'${outLabel}`
      );
      currentVLabel = outLabel;
      presetsUsed.push(`seam_cover_overlay@scene${ins.seamIndex + 1}`);
    });

    // Rapid Numbered List card overlays (upper-right slot from the run's
    // layout geometry, scaled to this frame), each enabled only on its
    // point's window — the per-point pattern interrupt.
    if (run.rapidList && cardOverlays.length) {
      const geo = run.rapidList.layout;
      const cardW = Math.max(2, Math.round((geo.card.w / geo.frameW) * renderW));
      const cardH = Math.max(2, Math.round((geo.card.h / geo.frameH) * renderH));
      const cardX = Math.round((geo.card.x / geo.frameW) * renderW);
      const cardY = Math.round((geo.card.y / geo.frameH) * renderH);
      cardOverlays.forEach((card, i) => {
        filterParts.push(
          `[${cardInputStartIdx + i}:v]scale=${cardW}:${cardH}:force_original_aspect_ratio=increase,crop=${cardW}:${cardH},setsar=1[card${i}]`
        );
        const outLabel = `[vcard${i}]`;
        filterParts.push(
          `${currentVLabel}[card${i}]overlay=x=${cardX}:y=${cardY}:enable='between(t,${card.startSec.toFixed(3)},${card.endSec.toFixed(3)})'${outLabel}`
        );
        currentVLabel = outLabel;
      });
    }

    // Caption backing only — a dark band behind the actual caption
    // text, NOT a full-frame black scrim. Standard runs keep the
    // headline band inside the safe column; rapid-list runs get
    // the band behind the subtitle zone (or no band when no spoken
    // subtitle renders). Batch 6: alpha floored for bright-stock
    // contrast (see captionBackingAlpha); band hugs the text.
    // Batch 32: splice the guarded LUT filter over the composited
    // scenes BEFORE the caption band/ASS, so the grade applies to
    // footage/cards and caption ink stays as authored. Neutral or
    // unchosen look splices nothing (disclosed in the gate result).
    if (batch32PreRender.lutFilterToApply) {
      filterParts.push(`${currentVLabel}${batch32PreRender.lutFilterToApply}[vlut]`);
      currentVLabel = '[vlut]';
    }
    // Format-seam splice: verified graph (labels remapped) over
    // the placement window (opening/scene/range/full reel), before
    // caption burn so captions and format ASS stay readable/synced.
    // The format stream is delayed to the placement start; total
    // duration, voice and caption timing are unchanged.
    if (formatSeam?.applied && formatSeam.filterGraph) {
      filterParts.push(formatSeam.filterGraph);
      filterParts.push(
        `[vfmtout]scale=${renderW}:${renderH},setsar=1,format=yuv420p,`
        + `setpts=PTS+${formatSeam.startSec.toFixed(3)}/TB[vfmtscaled]`,
      );
      const enable = `enable='between(t,${formatSeam.startSec.toFixed(3)},${formatSeam.endSec.toFixed(3)})'`;
      if (formatSeam.captionBandMode === 'split_reserve') {
        // Caption-band footage: overlay format only above/below the
        // reserved spoken-caption band (y 880..1280 on 1080x1920,
        // scaled to render size); original footage stays in band.
        const bandTop = Math.round((880 / 1920) * renderH);
        const bandBottom = Math.round((1280 / 1920) * renderH);
        filterParts.push('[vfmtscaled]split=2[vfmttop0][vfmtbot0]');
        if (formatSeam.format === 'relight_pass') {
          // Relight grade seam feather (15 Dec 2026): the graded
          // top/bottom overlays extend one feather (64px at 1920)
          // into the caption band with an alpha ramp (alphamerge
          // linear geq alpha mask), so the grade blends
          // into the ungraded band footage instead of a hard edge
          // at y880/y1280. Captions still burn on top afterwards.
          const feather = Math.max(2,
            Math.round((64 / 1920) * renderH / 2) * 2);
          const topH = bandTop + feather;
          const botY = bandBottom - feather;
          const botH = renderH - botY;
          const maskDur = formatSeam.durationSec.toFixed(3);
          const maskPts = `setpts=PTS+${formatSeam.startSec.toFixed(3)}/TB`;
          filterParts.push(
            `[vfmttop0]crop=w=${renderW}:h=${topH}:x=0:y=0,format=yuva420p[vfmttopraw]`);
          // Linear alpha ramp (geq mask; gradients source ramps
          // non-linearly and reached black before the band edge).
          filterParts.push(
            `color=c=white:s=${renderW}x${topH}:r=30:d=${maskDur}`
            + `,format=gray,geq=lum='min(255,max(0,255*(${topH}-Y)/${feather * 2}))'`
            + `,${maskPts}[vfmttopmask]`);
          filterParts.push('[vfmttopraw][vfmttopmask]alphamerge[vfmttop]');
          filterParts.push(
            `[vfmtbot0]crop=w=${renderW}:h=${botH}:x=0:y=${botY},format=yuva420p[vfmtbotraw]`);
          filterParts.push(
            `color=c=white:s=${renderW}x${botH}:r=30:d=${maskDur}`
            + `,format=gray,geq=lum='min(255,max(0,255*Y/${feather * 2}))'`
            + `,${maskPts}[vfmtbotmask]`);
          filterParts.push('[vfmtbotraw][vfmtbotmask]alphamerge[vfmtbot]');
          filterParts.push(
            `${currentVLabel}[vfmttop]overlay=x=0:y=0:${enable}[vfmttopapplied]`);
          filterParts.push(
            `[vfmttopapplied][vfmtbot]overlay=x=0:y=${botY}:${enable}[vfmtapplied]`);
        } else {
          filterParts.push(
            `[vfmttop0]crop=w=${renderW}:h=${bandTop}:x=0:y=0[vfmttop]`);
          filterParts.push(
            `[vfmtbot0]crop=w=${renderW}:h=${renderH - bandBottom}:x=0:y=${bandBottom}[vfmtbot]`);
          filterParts.push(
            `${currentVLabel}[vfmttop]overlay=x=0:y=0:${enable}[vfmttopapplied]`);
          filterParts.push(
            `[vfmttopapplied][vfmtbot]overlay=x=0:y=${bandBottom}:${enable}[vfmtapplied]`);
        }
      } else {
        // Full-frame key content (manga grid / depth transition):
        // disclosed in plan disclosures; captions burn on top.
        filterParts.push(
          `${currentVLabel}[vfmtscaled]overlay=x=0:y=0:${enable}[vfmtapplied]`);
      }
      currentVLabel = '[vfmtapplied]';
      presetsUsed.push(`format_${formatSeam.format}@${formatSeam.placementMode}`);
    }
    const backingAlpha = captionBackingAlpha(brandKit.scrimOpacity).toFixed(2);
    const escapedAss = escapePathForAssFilter(assPath);
    const backing = resolveCaptionBacking({
      run,
      karaokeStyle: params.karaokeStyle,
      brandKit,
      renderW,
      renderH,
    });
    const bandWindows = captionBandWindows({ run, karaokeStyle: params.karaokeStyle, brandKit });
    const bandFilter = backing ? buildCaptionBandFilter({ inputLabel: currentVLabel, backing, alpha: backingAlpha, windows: bandWindows }) : null;
    // Batch 8 unified punch: planned from the final scene durations
    // (post voice re-timing), fired on the finished frame so video,
    // image/stock and text-card scenes all interrupt identically.
    const scenePunches = planScenePunches(resolvedScenes, {
      verdictVariant: run.rapidList?.variant === 'verdict_5',
    });
    const punchFilter = buildUnifiedPunchFilter(
      scenePunches.map((p) => p.atSec),
      renderW,
      renderH,
    );
    const captionOutLabel = punchFilter || formatAssPath ? '[vcap]' : '[vout]';
    filterParts.push(
      bandFilter
        ? `${bandFilter},ass='${escapedAss}'${captionOutLabel}`
        : `${currentVLabel}ass='${escapedAss}'${captionOutLabel}`
    );
    let finalVLabel = captionOutLabel;
    if (formatAssPath) {
      const fmtOut = punchFilter ? '[vfmtass]' : '[vout]';
      filterParts.push(
        `${finalVLabel}ass='${escapePathForAssFilter(formatAssPath)}'${fmtOut}`,
      );
      finalVLabel = fmtOut;
    }
    if (punchFilter) {
      filterParts.push(`${finalVLabel}${punchFilter}[vout]`);
    }

    // Audio mix: voiceover 100%, music ducked 20-26 dB under voice (8%) or solo 38%.
    // Batch 23B: this flat render gain is one half of the ducking
    // stack — the arrange envelope is derived from it
    // (0.07 / 0.08 = 0.875, mediaSourcing) so the effective gain
    // under speech lands ~0.07, not the old 0.35 x 0.08 = 0.028.
    // Gains and loudness targets (-14..-16 LUFS, TP <= -1) unchanged.
    let audioOutLabel: string | null = null;
    if (voiceInputIdx >= 0 && musicInputIdx >= 0) {
      const musicGain = computeMusicDuckingGain(true);
      filterParts.push(`[${voiceInputIdx}:a]aresample=48000,volume=1.0[av]`);
      filterParts.push(`[${musicInputIdx}:a]aresample=48000,volume=${musicGain}[am]`);
      filterParts.push(`[av][am]amix=inputs=2:duration=longest:dropout_transition=1,apad,atrim=end=${totalDurationSec},${masterAudioChain}[aout]`);
      audioOutLabel = '[aout]';
    } else if (voiceInputIdx >= 0) {
      filterParts.push(`[${voiceInputIdx}:a]aresample=48000,volume=1.0,apad,atrim=end=${totalDurationSec},${masterAudioChain}[aout]`);
      audioOutLabel = '[aout]';
    } else if (musicInputIdx >= 0) {
      const musicGain = computeMusicDuckingGain(false);
      filterParts.push(`[${musicInputIdx}:a]aresample=48000,volume=${musicGain},apad,atrim=end=${totalDurationSec},${masterAudioChain}[aout]`);
      audioOutLabel = '[aout]';
    }

    const videosDir = path.join(DATA_ROOT, workspace.id, 'videos');
    fs.mkdirSync(videosDir, { recursive: true });
    const filename = `${safeRunId}-${renderW}x${renderH}.mp4`;
    const outPath = path.join(videosDir, filename);

    ffmpegArgs.push(
      '-filter_complex',
      filterParts.join(';'),
      '-map',
      '[vout]'
    );
    if (audioOutLabel) {
      ffmpegArgs.push('-map', audioOutLabel, '-c:a', 'aac', '-b:a', '160k', '-ar', '48000');
    } else {
      ffmpegArgs.push('-an');
    }
    ffmpegArgs.push(
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '20',
      '-profile:v', 'high',
      '-pix_fmt', 'yuv420p',
      '-r', String(FPS),
      // use_metadata_tags: MP4 muxer drops custom keys without it (verified batch 18A).
      '-movflags', '+faststart+use_metadata_tags',
      // Batch 18A render-time plan stamp: the artefact carries the
      // fingerprint of the plan it was rendered from.
      '-metadata', `${PLAN_FINGERPRINT_METADATA_KEY}=${planFingerprint}`,
      '-metadata', `proofcut_run_id=${safeRunId}`,
      '-t',
      String(totalDurationSec),
      outPath
    );

    // Async: encode must not block the event loop (Claude review).
    await execFileAsync('ffmpeg', ffmpegArgs, {
      timeout: serverRenderTimeoutMs(totalDurationSec),
      maxBuffer: 8 * 1024 * 1024,
    });

    // Batch 8 LUFS centring: measure the FINAL mix (premix two-pass
    // diverges on high-crest takes — dynamic loudnorm fallback +
    // limiter shaving; live B7 landed -16.2 vs -15 centre) and apply
    // corrective gain+limiter passes, video stream-copied, until
    // centred within ±0.4 LU or 4 passes run. Failure keeps the
    // original encode and is disclosed; QA below still gates on the
    // unchanged -16.5..-13.5 band and -1 dBTP ceiling.
    const loudnessCorrection: {
      passes: number;
      gainsDb: number[];
      beforeLufs: number | null;
      afterLufs: number | null;
      note: string;
    } = { passes: 0, gainsDb: [], beforeLufs: null, afterLufs: null, note: '' };
    if (audioOutLabel) {
      try {
        let measured = await measureLoudnessWithFfmpegAsync(outPath, 'final mix', SERVER_RENDER_CENTRE_LUFS);
        loudnessCorrection.beforeLufs = measured.measurement?.integratedLufs ?? null;
        loudnessCorrection.afterLufs = loudnessCorrection.beforeLufs;
        for (let pass = 0; pass < 4; pass++) {
          const plan = planLoudnessCorrection(
            measured.measurement?.integratedLufs ?? null,
            measured.measurement?.truePeakDb ?? null,
          );
          if (!plan) break;
          // Beside the output, not in tempDir: rename across filesystems
          // (tmpfs -> workspace) fails EXDEV and would skip correction.
          const correctedPath = `${outPath}.corrected-${pass}.mp4`;
          await execFileAsync('ffmpeg', [
            '-y', '-v', 'error', '-i', outPath,
            '-map', '0:v:0', '-map', '0:a:0',
            '-c:v', 'copy',
            '-af', buildLoudnessCorrectionFilter(plan.gainDb),
            '-c:a', 'aac', '-b:a', '160k', '-ar', '48000',
            // use_metadata_tags: MP4 muxer drops custom keys without it (verified batch 18A).
      '-movflags', '+faststart+use_metadata_tags',
            // Re-stamp explicitly: correction passes must not strip
            // the plan fingerprint from the artefact.
            '-metadata', `${PLAN_FINGERPRINT_METADATA_KEY}=${planFingerprint}`,
            '-metadata', `proofcut_run_id=${safeRunId}`,
            correctedPath,
          ], { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 });
          fs.renameSync(correctedPath, outPath);
          loudnessCorrection.passes += 1;
          loudnessCorrection.gainsDb.push(plan.gainDb);
          measured = await measureLoudnessWithFfmpegAsync(outPath, 'final mix', SERVER_RENDER_CENTRE_LUFS);
          loudnessCorrection.afterLufs = measured.measurement?.integratedLufs ?? null;
        }
        loudnessCorrection.note = loudnessCorrection.passes
          ? `LUFS centring: final mix ${loudnessCorrection.beforeLufs} -> ${loudnessCorrection.afterLufs} LUFS in ${loudnessCorrection.passes} corrective pass(es), gains ${loudnessCorrection.gainsDb.map((g) => `${g > 0 ? '+' : ''}${g}dB`).join(', ')} (target centre ${SERVER_RENDER_CENTRE_LUFS}).`
          : `LUFS centring: final mix already centred at ${loudnessCorrection.beforeLufs} LUFS (target ${SERVER_RENDER_CENTRE_LUFS} ±0.4); no corrective pass.`;
      } catch (err) {
        loudnessCorrection.note = 'LUFS centring correction failed (detail withheld); original encode kept, QA band unchanged.';
      }
    }

    // Probe QA on the written file; throws loudly on wrong dims/codec/
    // duration or lost audio instead of handing back a broken export.
    const qa = await probeServerRenderOutputAsync(outPath, {
      totalDurationSec,
      expectAudio: Boolean(audioOutLabel),
      width: renderW,
      height: renderH,
      planFingerprint,
    });
    if (loudnessCorrection.note) qa.notes.push(loudnessCorrection.note);
    if (scenePunches.length) {
      qa.notes.push(
        `Unified punch fired at ${scenePunches.map((p) => `${p.atSec}s (scene ${p.sceneIndex + 1}, ${p.source})`).join(', ')}.`,
      );
    }
    const textCardTreatment = resolvedScenes
      .filter((sc) => sc.isTextCard)
      .map((sc) => {
        const beats = planTextCardBeats(sc.durationSec);
        return { sceneIndex: sc.sceneIndex, durationSec: sc.durationSec, beatTimesSec: beats.beatTimesSec, maxStaticGapSec: beats.maxStaticGapSec };
      });
    if (textCardTreatment.length) {
      qa.notes.push(
        `Text-card designed treatment on scene(s) ${textCardTreatment.map((t) => `${t.sceneIndex + 1} (${t.durationSec}s, beats at ${t.beatTimesSec.join('/')}s, max static gap ${t.maxStaticGapSec}s)`).join(', ')}: warm charcoal panel, stepped brass rule, beat hairlines, slow scale — no static black card.`,
      );
    }
    const proofCardTreatment = resolvedScenes
      .filter((sc) => sc.proofCard)
      .map((sc) => ({
        sceneIndex: sc.sceneIndex,
        figures: sc.proofCard!.lines.map((l) => l.display),
        comparable: sc.proofCard!.comparable,
      }));
    if (proofCardTreatment.length) {
      qa.notes.push(
        `Proof card on scene(s) ${proofCardTreatment.map((t) => `${t.sceneIndex + 1} (buyer figures ${t.figures.join(', ')}${t.comparable ? '; proportional bars within the comparable group' : '; no bars — fewer than two comparable figures'})`).join(', ')}: plain paper receipt, figures verbatim from the buyer detail, none invented.`,
      );
    }
    const hookCardTreatment = resolvedScenes
      .filter((sc) => sc.hookCard)
      .map((sc) => ({
        sceneIndex: sc.sceneIndex,
        hookText: sc.hookCard!.hookText,
        stakeFigure: sc.hookCard!.stakeFigure,
        reason: sc.hookCard!.reason,
      }));
    if (hookCardTreatment.length) {
      qa.notes.push(
        `Hook card on scene(s) ${hookCardTreatment.map((t) => `${t.sceneIndex + 1} ("${t.hookText}"${t.stakeFigure ? `, stake figure ${t.stakeFigure} verbatim from the hook` : ''}; ${t.reason})`).join(', ')}: plain paper card on the warm matte instead of footage that did not match the hook stake; no stock/premise credit claimed.`,
      );
    }
    const demotableScenes = run.scenes.filter(
      (sc) => (isTextCardScene(sc) && sc.visualSourceType !== 'proof_card') || sc.visualSourceType === 'licensed_stock',
    ).length;
    const usedAssetIds = new Set(run.scenes.map((sc) => sc.visualAssetId).filter(Boolean));
    const unusedCreatorMaterial = demotableScenes
      ? workspace.materials
          .filter((m) => m.origin === 'creator_original' && !usedAssetIds.has(m.id))
          .filter((m) => ['on_camera', 'screen_proof'].includes(creatorMaterialRole(m)))
          .filter((m) => m.mediaUrl && !m.mediaUrl.startsWith('data:') && resolveLocalMediaFile(workspace.id, m.mediaUrl, tempDir, 0))
          .map((m) => `${m.title} [${creatorMaterialRole(m)}]`)
      : [];
    if (unusedCreatorMaterial.length) {
      qa.notes.push(
        `Registered creator material not assigned in this run (${unusedCreatorMaterial.join(', ')}) while ${demotableScenes} stock/text-card scene(s) remain. Render does not swap visuals after approval/manifest sealing; re-run generation with the creator lane (auto/human/screen) so it demotes stock and text cards.`,
      );
    }
    // Batch 31: dry render-plan consumption disclosed in QA either
    // way — sealed when supplied, unmeasured when absent.
    qa.notes.push(batch31RenderPlan
      ? batch31RenderPlan.seal.disclosure
      : 'Batch 31 render plan unmeasured: no overlay/zoom/speed plan was supplied to this render, so no plan verdict is claimed; existing edit-plan audit stands.');
    qa.notes.push(batch32PreRender.disclosure);
    // Batch 32 rendered-composite night read over the finished
    // file at each scene midpoint (local ffmpeg, zero quota).
    // Scene windows are the resolved render durations; the batch-31
    // source-frame samples ride along for the disclosed delta.
    // Unmeasured/partial never passes — the route seals it into
    // export QA (agency blocks, personal warns disclosed).
    const batch32CompositeNight = sampleCompositeNightForRender({
      filePath: outPath,
      scenes: resolvedScenes.map((sc, idx) => ({
        sceneNumber: run.scenes[idx]?.sceneNumber ?? idx + 1,
        durationSec: sc.durationSec,
      })),
      renderedFile: {
        filename,
        sha256: null,
        width: qa.width || null,
        height: qa.height || null,
        durationSec: qa.durationSec ?? totalDurationSec,
      },
      sourceSamples: run.nightLuminanceSamples ?? null,
    });
    qa.notes.push(batch32CompositeNight.disclosure);
    if (seamRenderApply) qa.notes.push(...seamRenderApply.disclosures);
    if (formatSeam) qa.notes.push(...formatSeam.disclosures);
    const stat = fs.statSync(outPath);
    const mediaUrl = `/api/creators/${workspace.id}/videos/${filename}`;
    const captionAnimationDefault =
      params.captionAnimationOverride ??
      run.captionAnimationDefault ??
      run.scenes[0]?.captionAnimation ??
      'word_stagger';

    return {
      mediaUrl,
      filename,
      sizeBytes: stat.size,
      totalDurationSec,
      transitionsUsed,
      presetsUsed,
      editPlanExecution,
      captionAnimationDefault,
      format: 'mp4',
      width: qa.width,
      height: qa.height,
      loopBlendSec: loopPlan.blendSec,
      qa,
      sourceLoudness,
      punchTimesSec: scenePunches.map((p) => p.atSec),
      textCardTreatment,
      proofCardTreatment,
      hookCardTreatment,
      unusedCreatorMaterial,
      loudnessCorrection,
      planFingerprint,
      batch31RenderPlan,
      batch32PreRender,
      batch32CompositeNight,
      seamRenderApply,
      formatSeam,
    };
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup failure
    }
  }
}

/** Back-compat alias: route/type callers still using the WebM name now
 * receive the 1080x1920 H.264 MP4 (mediaUrl ends .mp4). Rename callers to
 * renderRunToServerMp4 when convenient; behaviour is identical. */
export const renderRunToServerWebm = renderRunToServerMp4;
