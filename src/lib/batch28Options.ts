/**
 * Batch 28 piece D — problem hunt + new options (dry, local, zero quota).
 *
 * Hunted outside parallel-owned modules (uploadReel, uploadChecksum,
 * providerOutputRepair, hookScore, compositionScore, colourCast,
 * typeScale, layoutSafeZones, captionRules, proofStats,
 * screenplayParser, llmResilience, batch27Options, UI/store/approval
 * wiring). Probed defects (evidence in docs/batch28-new-options.md):
 *  - ffmpegFilters: buildXfadeStep(NaN) emits "duration=NaN:offset=NaN";
 *    overlay/focal-crop/safe-zone guides embed NaN/negative geometry;
 *    opacity fadeOutStart NaN emits st=NaN; speed ramp accepts negative
 *    starts, overlaps and NaN speed (silently clamped to 0.25) and
 *    reports a 30s output for 13s of segments; easingExpr/keyframeExpr
 *    interpolate caller variable names unescaped (filter-expression
 *    injection if a var name ever comes from plan data); empty zoom
 *    keyframes emit zoompan z='0' (division by zoom downstream).
 *  - timelineEditor: totalDurationSec(Infinity,-5) = Infinity,
 *    sceneStartsSec goes negative; captionWindowSec(NaN) returns NaN
 *    offset/duration; splitTextAtFraction(NaN) returns an empty first
 *    half; trim stores NaN caption timing with ok:true; caption_text
 *    silently truncates at 2000 chars; exportQa passes true peak
 *    +5 dBTP (never checked), negative/Infinity file size as "pass".
 *  - beatSyncCut/soundPlanAudit: NaN min/max/hookHold/tolerance opts
 *    return ok:true with a single 10s shot; targetDurationSec -5
 *    returns ok:true, total -5s, zero shots; auditSoundPlan passes
 *    with NaN scene/cue counts and with 99 cues on 2 scenes;
 *    auditDuckingPlan passes renderGain 2.0 (outside-voice gain 2,
 *    clipping) when the envelope happens to stack to 0.07, and voice
 *    windows outside the reel inflate coverage to 100%.
 *  - stockLicenceRecord: auditStockLicencePicks trusts stored flags —
 *    a pick labelled "licence unknown" with licenceUnknown:false /
 *    commercialAllowed:true audits clean; 99 extra clean picks dilute
 *    unknownShare to 0.01; empty picks [] with a stock scene reports
 *    recorded:true, unknownShare 0; sanitize keeps duplicate scene
 *    numbers and javascript: source URLs; sceneNeedsLicenceRecord
 *    misses case variants / unclassified source types carrying an
 *    asset id.
 *  - audioProcessing: parseWavPcm16 accepts data-before-fmt / no-fmt
 *    WAVs and invents 24000Hz mono; channels 255 / sampleRate 1 pass;
 *    truncated data chunks are silently shortened; loudness with NaN
 *    sampleRate reports NaN duration with hasAudio:true; silence
 *    reports hasAudio:true; normalizeWavBase64(NaN target/ceiling)
 *    silences the voice and still reports normalized:true;
 *    isSafeRemoteMediaUrl allows foo.localhost, localhost., CGNAT
 *    100.64/10, multicast 224/4 and broadcast 255.255.255.255.
 *  - captionGrammar (specced, not built — see doc): non-ASCII tokens
 *    are stripped, so a Hindi caption/voice pair aligns 0 and blocks
 *    as a noun label; "-5%" matches "5%" (sign dropped); one shared
 *    number marks every caption number matched; durationSec Infinity
 *    gives charsPerSec 0 and passes the gate.
 *
 * Design rule (batches 25-27): invalid/NaN/unparseable input BLOCKS or
 * reads unmeasured, never passes; nothing silently clamps, truncates
 * or substitutes. Fixes live in this NEW file only as strict audits
 * that delegate to the existing builders/audits only on valid input;
 * existing modules are not edited.
 *
 * BUILT: 1 strict FFmpeg filter-plan audit, 2 timeline + export-QA
 * integrity, 3 beat/sound-plan integrity, 4 stock-licence snapshot
 * integrity (flags recomputed, share over needed scenes), 5 WAV /
 * normalize / remote-media intake integrity.
 * Honesty: thresholds are disclosed planning defaults, not measured
 * outcomes or platform rules. Licence status is surfaced, never
 * cleared. Nothing publishes/exports/renders/fetches; every output
 * ends at the human approval gate. Quota: pure/local, zero provider
 * calls; options 1/5 exist to avoid render/download spend on corrupt
 * plans and files.
 */
import { planBeatSyncCut, type BeatMap, type BeatSyncOptions, type BeatSyncPlan, type CutClipInput } from './beatSyncCut';
import {
  buildFocalCropScale, buildKeyframedOverlay, buildKeyframedZoom, buildOpacityFilter,
  buildSafeZoneGuides, buildSpeedRamp, buildXfadeStep, XFADE_TRANSITIONS,
  type Keyframe, type SpeedRampPlan, type SpeedSegment, type XfadeStep,
} from './ffmpegFilters';
import { commercialAllowedForLicence, licenceRestrictions } from './licenceRules';
import {
  auditDuckingPlan, auditSoundPlan,
  type DuckingPlanAudit, type DuckingPlanInput, type SoundPlanAudit, type SoundPlanAuditInput,
} from './soundPlanAudit';
import {
  isOverlongStockLicenceLabel, sceneNeedsLicenceRecord,
  STOCK_LICENCE_LABEL_MAX_CHARS, type StockLicencePickRecord,
} from './stockLicenceRecord';
import { MAX_CAPTION_CHARS, MAX_SCENE_SEC, MAX_TOTAL_SEC, MIN_SCENE_SEC } from './timelineEditor';
import type { ReelScene } from '../types/studio';

export const BATCH28_VERSION = 'batch28-2026-12-14';
export const APPROVAL_GATE_NOTE =
  'Human approval required before publish/export/render. Nothing here auto-posts.';
export const QUOTA_NOTE = 'Pure local audit: zero provider calls, zero quota.';

export type Verdict = 'pass' | 'warn' | 'block';
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const verdictOf = (blocks: string[], warns: string[]): Verdict =>
  blocks.length ? 'block' : warns.length ? 'warn' : 'pass';

/* ------------------------------------------------------------------ */
/* 1. Strict FFmpeg filter-plan audit                                  */
/* ------------------------------------------------------------------ */

/** Expression variables the builders may legitimately interpolate. */
export const ALLOWED_EXPRESSION_VARS = ['p', 't', 'n', 'on', 'iw', 'ih', 'W', 'H', 'w', 'h'] as const;

export interface FfmpegFilterPlanInput {
  xfade?: { transition: string; accumulatedSec: number; nextClipSec: number; durationSec?: number };
  overlay?: {
    xKeyframes: Keyframe[]; yKeyframes: Keyframe[]; outWidth?: number; outHeight?: number;
    overlayWidth: number; overlayHeight: number; safeRightPx?: number; safeBottomPx?: number;
  };
  focalCrop?: {
    srcWidth: number; srcHeight: number; focalXNorm?: number; focalYNorm?: number;
    outWidth?: number; outHeight?: number;
  };
  guides?: { outWidth?: number; outHeight?: number; trayHeightPx?: number; railWidthPx?: number; topBarPx?: number };
  opacity?: { fadeInSec?: number; fadeOutStartSec?: number; fadeOutSec?: number; constantAlpha?: number };
  speedSegments?: SpeedSegment[];
  speedHasAudio?: boolean;
  zoom?: { keyframes: Keyframe[]; durationSec: number; fps?: number; outWidth?: number; outHeight?: number };
  /** Caller-supplied expression variable names, if any plan carries them. */
  expressionVars?: string[];
}

export interface FfmpegFilterPlanAudit {
  verdict: Verdict;
  blocks: string[];
  warnings: string[];
  /** Built only for sections that validated; null = do not render that section. */
  filters: {
    xfade: XfadeStep | null; overlay: string | null; focalCrop: string | null;
    guides: string | null; opacity: string | null; speedRamp: SpeedRampPlan | null; zoom: string | null;
  };
  disclosure: string;
}

function checkKeyframes(kfs: Keyframe[] | undefined, label: string, blocks: string[], valueRange?: [number, number]): boolean {
  if (!Array.isArray(kfs) || kfs.length === 0) { blocks.push(`${label}: no keyframes — builder would emit a constant/zero expression`); return false; }
  let ok = true;
  let prevT = -Infinity;
  kfs.forEach((k, i) => {
    if (!finite(k?.tSec) || k.tSec < 0) { blocks.push(`${label}[${i}]: tSec ${String(k?.tSec)} is not a finite non-negative time`); ok = false; }
    else if (k.tSec <= prevT && i > 0) { blocks.push(`${label}[${i}]: keyframe times must strictly increase`); ok = false; }
    else prevT = k.tSec;
    if (!finite(k?.value)) { blocks.push(`${label}[${i}]: value ${String(k?.value)} is not finite`); ok = false; }
    else if (valueRange && (k.value < valueRange[0] || k.value > valueRange[1])) {
      blocks.push(`${label}[${i}]: value ${k.value} outside ${valueRange[0]}-${valueRange[1]} — builder would silently clamp it`); ok = false;
    }
  });
  return ok;
}

export function auditFfmpegFilterPlan(input: FfmpegFilterPlanInput): FfmpegFilterPlanAudit {
  try { return auditFfmpegFilterPlanInner(input); } catch (err) {
    // Batch29: source builders now throw on combos this audit does
    // not pre-validate; a throw is a block, never a crash/pass.
    return { verdict: 'block', disclosure: 'Filter plan blocked: source builder rejected the plan.', blocks: [`filter plan invalid: ${err instanceof Error ? err.message : String(err)}`], warnings: [], filters: { xfade: null, overlay: null, focalCrop: null, guides: null, opacity: null, speedRamp: null, zoom: null } };
  }
}
function auditFfmpegFilterPlanInner(input: FfmpegFilterPlanInput): FfmpegFilterPlanAudit {
  const blocks: string[] = [];
  const warnings: string[] = [];
  const filters: FfmpegFilterPlanAudit['filters'] = {
    xfade: null, overlay: null, focalCrop: null, guides: null, opacity: null, speedRamp: null, zoom: null,
  };
  const posDim = (v: unknown, label: string): v is number => {
    if (!finite(v) || v <= 0) { blocks.push(`${label}: ${String(v)} is not a finite positive dimension`); return false; }
    return true;
  };

  for (const v of input.expressionVars ?? []) {
    if (!(ALLOWED_EXPRESSION_VARS as readonly string[]).includes(v)) {
      blocks.push(`expression variable "${v}" is not allow-listed — builders interpolate var names unescaped, so plan-supplied names are a filter-injection risk`);
    }
  }

  if (input.xfade) {
    const x = input.xfade; let ok = true;
    if (!(XFADE_TRANSITIONS as readonly string[]).includes(x.transition)) {
      blocks.push(`xfade transition "${x.transition}" is not a known xfade name — builder would silently substitute "fade"`); ok = false;
    }
    if (!finite(x.accumulatedSec) || x.accumulatedSec <= 0) { blocks.push(`xfade accumulatedSec ${String(x.accumulatedSec)} is not finite positive`); ok = false; }
    if (!finite(x.nextClipSec) || x.nextClipSec <= 0) { blocks.push(`xfade nextClipSec ${String(x.nextClipSec)} is not finite positive`); ok = false; }
    const dur = x.durationSec ?? 0.4;
    if (!finite(dur) || dur <= 0) { blocks.push(`xfade durationSec ${String(x.durationSec)} is not finite positive`); ok = false; }
    else if (ok && dur > Math.min(x.accumulatedSec, x.nextClipSec) / 2) {
      blocks.push(`xfade duration ${dur}s exceeds half the shorter clip — builder would silently clamp it, changing the planned cut`); ok = false;
    }
    if (ok) filters.xfade = buildXfadeStep(x);
  }

  if (input.overlay) {
    const o = input.overlay; let ok = true;
    ok = checkKeyframes(o.xKeyframes, 'overlay.xKeyframes', blocks) && ok;
    ok = checkKeyframes(o.yKeyframes, 'overlay.yKeyframes', blocks) && ok;
    const w = o.outWidth ?? 1080, h = o.outHeight ?? 1920;
    ok = posDim(w, 'overlay.outWidth') && ok; ok = posDim(h, 'overlay.outHeight') && ok;
    ok = posDim(o.overlayWidth, 'overlay.overlayWidth') && ok;
    ok = posDim(o.overlayHeight, 'overlay.overlayHeight') && ok;
    const sr = o.safeRightPx ?? 150, sb = o.safeBottomPx ?? 330;
    if (!finite(sr) || sr < 0 || !finite(sb) || sb < 0) { blocks.push('overlay safe-zone reserves must be finite non-negative'); ok = false; }
    if (ok && (o.overlayWidth + sr > w || o.overlayHeight + sb > h)) {
      blocks.push('overlay plus safe-zone reserves exceeds the frame — it would be pinned to 0,0 under platform UI'); ok = false;
    }
    if (ok) filters.overlay = buildKeyframedOverlay(o);
  }

  if (input.focalCrop) {
    const f = input.focalCrop; let ok = true;
    ok = posDim(f.srcWidth, 'focalCrop.srcWidth') && ok;
    ok = posDim(f.srcHeight, 'focalCrop.srcHeight') && ok;
    if (ok && (f.srcWidth < 16 || f.srcHeight < 16)) { blocks.push('focalCrop source below 16px — builder would silently upscale the crop maths'); ok = false; }
    for (const [v, label] of [[f.focalXNorm, 'focalXNorm'], [f.focalYNorm, 'focalYNorm']] as const) {
      if (v !== undefined && (!finite(v) || v < 0 || v > 1)) { blocks.push(`focalCrop.${label} ${String(v)} outside 0-1 — builder would silently clamp the focal point`); ok = false; }
    }
    if (ok) filters.focalCrop = buildFocalCropScale(f);
  }

  if (input.guides) {
    const g = input.guides; let ok = true;
    // Batch 48A: explicit frame dims required; insets scale with frame.
    const w = g.outWidth, h = g.outHeight;
    ok = posDim(w, 'guides.outWidth (explicit frame dim required)') && ok;
    ok = posDim(h, 'guides.outHeight (explicit frame dim required)') && ok;
    const tray = g.trayHeightPx ?? Math.round(672 * (h ?? 1920) / 1920);
    const rail = g.railWidthPx ?? Math.round(192 * (w ?? 1080) / 1080);
    const top = g.topBarPx ?? Math.round(288 * (h ?? 1920) / 1920);
    if (!finite(tray) || tray < 0 || tray > (h ?? 0)) { blocks.push(`guides.trayHeightPx ${String(g.trayHeightPx)} outside 0-frame height`); ok = false; }
    if (!finite(rail) || rail < 0 || rail > (w ?? 0)) { blocks.push(`guides.railWidthPx ${String(g.railWidthPx)} outside 0-frame width`); ok = false; }
    if (!finite(top) || top < 0 || top > (h ?? 0)) { blocks.push(`guides.topBarPx ${String(g.topBarPx)} outside 0-frame height`); ok = false; }
    if (ok) filters.guides = buildSafeZoneGuides({ ...g, outWidth: w as number, outHeight: h as number });
  }

  if (input.opacity) {
    const o = input.opacity; let ok = true;
    if (o.constantAlpha !== undefined && (!finite(o.constantAlpha) || o.constantAlpha < 0 || o.constantAlpha > 1)) {
      blocks.push(`opacity.constantAlpha ${String(o.constantAlpha)} outside 0-1 — builder would silently clamp it`); ok = false;
    }
    for (const [v, label] of [[o.fadeInSec, 'fadeInSec'], [o.fadeOutSec, 'fadeOutSec']] as const) {
      if (v !== undefined && (!finite(v) || v < 0)) { blocks.push(`opacity.${label} ${String(v)} is not finite non-negative`); ok = false; }
    }
    if (o.constantAlpha === undefined && !(o.fadeInSec ?? 0) && !(o.fadeOutSec ?? 0)) {
      blocks.push('opacity has no constantAlpha or fade — builder would emit a format-only no-op'); ok = false;
    }
    if ((o.fadeOutSec ?? 0) > 0 && (!finite(o.fadeOutStartSec) || (o.fadeOutStartSec as number) < 0)) {
      blocks.push(`opacity.fadeOutStartSec ${String(o.fadeOutStartSec)} must be finite non-negative when fadeOutSec is set — builder emits st=NaN otherwise`); ok = false;
    }
    if (ok) filters.opacity = buildOpacityFilter(o);
  }

  if (input.speedSegments) {
    const segs = input.speedSegments; let ok = true;
    if (!Array.isArray(segs) || segs.length === 0) { blocks.push('speedSegments: empty — builder throws at render time'); ok = false; }
    const sorted = [...(segs ?? [])].sort((a, b) => (a?.startSec ?? 0) - (b?.startSec ?? 0));
    sorted.forEach((s, i) => {
      if (!finite(s?.startSec) || s.startSec < 0) { blocks.push(`speedSegments[${i}].startSec ${String(s?.startSec)} is not finite non-negative`); ok = false; }
      if (!finite(s?.endSec) || (finite(s?.startSec) && s.endSec <= s.startSec)) { blocks.push(`speedSegments[${i}] end must be finite and after start`); ok = false; }
      if (!finite(s?.speed) || s.speed < 0.25 || s.speed > 4) {
        blocks.push(`speedSegments[${i}].speed ${String(s?.speed)} outside 0.25-4 — builder would silently clamp it, desyncing audio/video duration`); ok = false;
      }
      if (i > 0 && finite(s?.startSec) && finite(sorted[i - 1]?.endSec)) {
        if (s.startSec < sorted[i - 1].endSec) { blocks.push(`speedSegments[${i}] overlaps the previous segment — concat would duplicate footage`); ok = false; }
        else if (s.startSec > sorted[i - 1].endSec) warnings.push(`speedSegments gap before segment ${i} — footage between segments is dropped by concat; confirm that is the edit`);
      }
    });
    if (ok) filters.speedRamp = buildSpeedRamp({ segments: segs, hasAudio: input.speedHasAudio ?? false });
  }

  if (input.zoom) {
    const z = input.zoom; let ok = checkKeyframes(z.keyframes, 'zoom.keyframes', blocks, [1, 3]);
    if (!finite(z.durationSec) || z.durationSec <= 0) { blocks.push(`zoom.durationSec ${String(z.durationSec)} is not finite positive`); ok = false; }
    if (z.fps !== undefined && (!finite(z.fps) || z.fps < 1 || z.fps > 60)) { blocks.push(`zoom.fps ${String(z.fps)} outside 1-60 — builder would silently clamp it`); ok = false; }
    if (ok) filters.zoom = buildKeyframedZoom(z);
  }

  const verdict = verdictOf(blocks, warnings);
  return {
    verdict, blocks, warnings, filters,
    disclosure:
      `FFmpeg filter-plan audit ${verdict.toUpperCase()}: filters built only for validated sections; ` +
      'a blocked section returns null instead of a NaN/clamped filter string. ' + QUOTA_NOTE + ' ' + APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 2. Timeline + export-QA integrity                                   */
/* ------------------------------------------------------------------ */

export interface TimelineSceneLike {
  sceneNumber?: number;
  durationSec: number;
  captionOffsetSec?: number;
  captionDurationSec?: number;
  onScreenCaption?: string;
}

export interface TimelineIntegrityAudit {
  verdict: Verdict;
  blocks: string[];
  warnings: string[];
  /** Null when any duration is corrupt — never Infinity/negative. */
  totalSec: number | null;
  startsSec: number[] | null;
  disclosure: string;
}

export function auditTimelineIntegrity(scenes: readonly TimelineSceneLike[]): TimelineIntegrityAudit {
  const blocks: string[] = [];
  const warnings: string[] = [];
  if (!Array.isArray(scenes) || scenes.length === 0) blocks.push('no scenes on the timeline');
  const seenNumbers = new Set<number>();
  let total = 0;
  const starts: number[] = [];
  (scenes ?? []).forEach((s, i) => {
    const label = `scene ${i + 1}`;
    if (s?.sceneNumber !== undefined) {
      if (!Number.isInteger(s.sceneNumber) || s.sceneNumber < 1) blocks.push(`${label}: sceneNumber ${String(s.sceneNumber)} is not a positive integer`);
      else if (seenNumbers.has(s.sceneNumber)) blocks.push(`${label}: duplicate sceneNumber ${s.sceneNumber} — licence/approval records keyed by scene number would collide`);
      else seenNumbers.add(s.sceneNumber);
    }
    if (!finite(s?.durationSec) || s.durationSec <= 0) {
      blocks.push(`${label}: durationSec ${String(s?.durationSec)} is not finite positive — totals/starts would be Infinity, negative or NaN`);
    } else {
      if (s.durationSec < MIN_SCENE_SEC) warnings.push(`${label}: ${s.durationSec}s is below the ${MIN_SCENE_SEC}s editor minimum`);
      if (s.durationSec > MAX_SCENE_SEC) blocks.push(`${label}: ${s.durationSec}s exceeds the ${MAX_SCENE_SEC}s editor maximum`);
      starts.push(Math.round(total * 100) / 100);
      total += s.durationSec;
    }
    const hasOffset = s?.captionOffsetSec !== undefined;
    const hasDur = s?.captionDurationSec !== undefined;
    if (hasOffset && (!finite(s.captionOffsetSec) || (s.captionOffsetSec as number) < 0)) {
      blocks.push(`${label}: captionOffsetSec ${String(s.captionOffsetSec)} is not finite non-negative — caption window would be NaN`);
    }
    if (hasDur && (!finite(s.captionDurationSec) || (s.captionDurationSec as number) <= 0)) {
      blocks.push(`${label}: captionDurationSec ${String(s.captionDurationSec)} is not finite positive — caption window would be NaN/empty`);
    }
    if (hasOffset && hasDur && finite(s.captionOffsetSec) && finite(s.captionDurationSec) && finite(s.durationSec)
      && (s.captionOffsetSec as number) + (s.captionDurationSec as number) > s.durationSec + 0.001) {
      blocks.push(`${label}: caption window runs past the scene end`);
    }
    if (typeof s?.onScreenCaption === 'string' && s.onScreenCaption.length > MAX_CAPTION_CHARS) {
      warnings.push(`${label}: caption is ${s.onScreenCaption.length} chars — the editor silently truncates at ${MAX_CAPTION_CHARS}; shorten it deliberately`);
    }
  });
  if (finite(total) && total > MAX_TOTAL_SEC) blocks.push(`timeline total ${Math.round(total)}s exceeds the ${MAX_TOTAL_SEC}s editor maximum`);
  const corrupt = blocks.some((b) => b.includes('durationSec'));
  const verdict = verdictOf(blocks, warnings);
  return {
    verdict, blocks, warnings,
    totalSec: corrupt || !scenes?.length ? null : Math.round(total * 100) / 100,
    startsSec: corrupt || !scenes?.length ? null : starts,
    disclosure:
      `Timeline integrity ${verdict.toUpperCase()}: corrupt durations read total/starts as null (unmeasured), ` +
      'never Infinity or negative. ' + QUOTA_NOTE + ' ' + APPROVAL_GATE_NOTE,
  };
}

/** Split fraction must be a real interior fraction; NaN empties half the text. */
export function auditSplitFraction(fraction: number): { verdict: Verdict; blocks: string[] } {
  const blocks: string[] = [];
  if (!finite(fraction) || fraction <= 0 || fraction >= 1) {
    blocks.push(`split fraction ${String(fraction)} is not a finite fraction inside (0,1) — splitTextAtFraction would return an empty first half`);
  }
  return { verdict: blocks.length ? 'block' : 'pass', blocks };
}

/** Planning default, disclosed: rendered true peak must stay at/below this. */
export const TRUE_PEAK_CEILING_DBTP = -1.0;

export interface StrictExportQaInput {
  presetWidth: number; presetHeight: number;
  measuredWidth?: number | null; measuredHeight?: number | null;
  measuredDurationSec?: number | null; sceneTotalSec: number; sceneCount: number;
  measuredLufs?: number | null; measuredTruePeakDb?: number | null;
  hasAudio?: boolean | null; sizeBytes?: number | null;
}
export interface StrictExportQaCheck { id: string; status: 'pass' | 'warn' | 'fail' | 'not_measured'; measuredValue: string }
export interface StrictExportQa { verdict: Verdict; checks: StrictExportQaCheck[]; disclosure: string }

export function strictExportQa(input: StrictExportQaInput): StrictExportQa {
  const checks: StrictExportQaCheck[] = [];
  const corrupt = (v: unknown) => v !== undefined && v !== null && !finite(v);

  if (corrupt(input.measuredWidth) || corrupt(input.measuredHeight)
    || (finite(input.measuredWidth) && (input.measuredWidth as number) <= 0)
    || (finite(input.measuredHeight) && (input.measuredHeight as number) <= 0)) {
    checks.push({ id: 'dimensions', status: 'fail', measuredValue: `corrupt measured dimensions ${String(input.measuredWidth)}x${String(input.measuredHeight)}` });
  } else if (finite(input.measuredWidth) && finite(input.measuredHeight)) {
    const ok = input.measuredWidth === input.presetWidth && input.measuredHeight === input.presetHeight;
    checks.push({ id: 'dimensions', status: ok ? 'pass' : 'fail', measuredValue: `${input.measuredWidth}x${input.measuredHeight} (preset ${input.presetWidth}x${input.presetHeight})` });
  } else checks.push({ id: 'dimensions', status: 'not_measured', measuredValue: 'Not rendered yet — render to measure.' });

  if (corrupt(input.measuredDurationSec) || !finite(input.sceneTotalSec) || input.sceneTotalSec <= 0
    || !Number.isInteger(input.sceneCount) || input.sceneCount < 1) {
    checks.push({ id: 'duration', status: 'fail', measuredValue: `corrupt duration inputs (rendered ${String(input.measuredDurationSec)}, scenes ${String(input.sceneTotalSec)}s/${String(input.sceneCount)})` });
  } else if (finite(input.measuredDurationSec)) {
    const drift = Math.abs((input.measuredDurationSec as number) - input.sceneTotalSec);
    checks.push({ id: 'duration', status: drift <= 0.75 ? 'pass' : 'warn', measuredValue: `${input.measuredDurationSec}s rendered vs ${input.sceneTotalSec}s of scenes` });
  } else checks.push({ id: 'duration', status: 'not_measured', measuredValue: `${input.sceneTotalSec}s of scenes; rendered duration not measured yet.` });

  if (corrupt(input.measuredLufs) || corrupt(input.measuredTruePeakDb)) {
    checks.push({ id: 'loudness', status: 'fail', measuredValue: `corrupt loudness measurement (LUFS ${String(input.measuredLufs)}, true peak ${String(input.measuredTruePeakDb)})` });
  } else if (finite(input.measuredTruePeakDb) && (input.measuredTruePeakDb as number) > TRUE_PEAK_CEILING_DBTP) {
    checks.push({ id: 'loudness', status: 'fail', measuredValue: `true peak ${input.measuredTruePeakDb} dBTP above the ${TRUE_PEAK_CEILING_DBTP} dBTP planning ceiling — clipping/distortion risk on platform transcode, regardless of LUFS` });
  } else if (finite(input.measuredLufs)) {
    const ok = Math.abs((input.measuredLufs as number) - -14) <= 2.5;
    checks.push({
      id: 'loudness', status: ok ? 'pass' : 'warn',
      measuredValue: `${input.measuredLufs} LUFS measured (target -14 +/-2.5)${finite(input.measuredTruePeakDb) ? ` · true peak ${input.measuredTruePeakDb} dBTP` : ' · true peak not measured'}`,
    });
  } else {
    checks.push({ id: 'loudness', status: 'not_measured', measuredValue: input.hasAudio === false ? 'No audio track — no loudness claimed.' : 'Not measured yet — render to measure.' });
  }

  if (corrupt(input.sizeBytes) || (finite(input.sizeBytes) && (input.sizeBytes as number) < 0)) {
    checks.push({ id: 'size', status: 'fail', measuredValue: `corrupt file size ${String(input.sizeBytes)}` });
  } else if (finite(input.sizeBytes) && (input.sizeBytes as number) > 0) {
    checks.push({ id: 'size', status: 'pass', measuredValue: `${Math.round((input.sizeBytes as number) / 1024)} KB` });
  } else if (input.sizeBytes === 0) {
    checks.push({ id: 'size', status: 'fail', measuredValue: '0-byte render — nothing was written' });
  } else checks.push({ id: 'size', status: 'not_measured', measuredValue: 'Not rendered yet.' });

  const verdict: Verdict = checks.some((c) => c.status === 'fail') ? 'block'
    : checks.some((c) => c.status === 'warn' || c.status === 'not_measured') ? 'warn' : 'pass';
  return {
    verdict, checks,
    disclosure:
      `Strict export QA ${verdict.toUpperCase()}: corrupt measurements fail (never pass), true peak is checked ` +
      `against the disclosed ${TRUE_PEAK_CEILING_DBTP} dBTP planning ceiling, unmeasured stays unmeasured. ` +
      QUOTA_NOTE + ' ' + APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 3. Beat / sound-plan integrity                                      */
/* ------------------------------------------------------------------ */

/** Planning defaults, disclosed: plausible musical tempo / tolerance. */
export const BPM_PLAUSIBLE_RANGE: readonly [number, number] = [20, 300];
export const BEAT_TOLERANCE_MAX_SEC = 0.5;

export interface BeatSoundPlanInput {
  beat?: { clips: CutClipInput[]; beatMap: BeatMap; opts?: BeatSyncOptions };
  sound?: SoundPlanAuditInput;
  ducking?: DuckingPlanInput;
}
export interface BeatSoundPlanAudit {
  verdict: Verdict;
  blocks: string[];
  warnings: string[];
  beatPlan: BeatSyncPlan | null;
  disclosures: string[];
  soundAudit: SoundPlanAudit | null;
  duckingAudit: DuckingPlanAudit | null;
  disclosure: string;
}

export function auditBeatSoundPlan(input: BeatSoundPlanInput): BeatSoundPlanAudit {
  const blocks: string[] = [];
  const warnings: string[] = [];
  let beatPlan: BeatSyncPlan | null = null;
  let soundAudit: SoundPlanAudit | null = null;
  let duckingAudit: DuckingPlanAudit | null = null;
  const disclosures: string[] = [];
  const gainOk = (v: unknown, label: string): boolean => {
    if (v === undefined || v === null) return true;
    if (!finite(v) || v <= 0 || v > 1) {
      blocks.push(`${label} ${String(v)} outside (0,1] — a gain above unity boosts/clips; stacked-gain arithmetic must not hide it`);
      return false;
    }
    return true;
  };
  const bpmOk = (v: unknown, label: string): boolean => {
    if (v === undefined || v === null) return true;
    if (!finite(v) || v < BPM_PLAUSIBLE_RANGE[0] || v > BPM_PLAUSIBLE_RANGE[1]) {
      blocks.push(`${label} ${String(v)} outside the disclosed plausible ${BPM_PLAUSIBLE_RANGE[0]}-${BPM_PLAUSIBLE_RANGE[1]} BPM range`);
      return false;
    }
    return true;
  };

  if (input.beat) {
    const { clips, beatMap, opts = {} } = input.beat;
    let ok = true;
    const ids = new Set<string>();
    let total = 0;
    (clips ?? []).forEach((c, i) => {
      if (!c?.id || typeof c.id !== 'string') { blocks.push(`beat clip ${i + 1}: missing id`); ok = false; }
      else if (ids.has(c.id)) { blocks.push(`beat clip id "${c.id}" is duplicated — shots cannot be traced to a unique source clip`); ok = false; }
      else ids.add(c.id);
      if (!finite(c?.durationSec) || c.durationSec <= 0) { blocks.push(`beat clip ${i + 1}: durationSec ${String(c?.durationSec)} is not finite positive`); ok = false; }
      else total += c.durationSec;
    });
    if (!clips?.length) { blocks.push('beat plan: no clips'); ok = false; }
    const minShot = opts.minShotSec ?? 0.8, maxShot = opts.maxShotSec ?? 4;
    const hookHold = opts.hookHoldSec ?? 2.5, tolerance = opts.beatToleranceSec ?? 0.06;
    if (!finite(minShot) || minShot <= 0) { blocks.push(`minShotSec ${String(opts.minShotSec)} is not finite positive — planner returns ok:true with one uncut shot`); ok = false; }
    if (!finite(maxShot) || (finite(minShot) && maxShot < minShot)) { blocks.push(`maxShotSec ${String(opts.maxShotSec)} is not finite / below minShotSec`); ok = false; }
    if (!finite(hookHold) || hookHold < 0) { blocks.push(`hookHoldSec ${String(opts.hookHoldSec)} is not finite non-negative — the hook hold silently disappears`); ok = false; }
    if (!finite(tolerance) || tolerance < 0 || tolerance > BEAT_TOLERANCE_MAX_SEC) {
      blocks.push(`beatToleranceSec ${String(opts.beatToleranceSec)} outside 0-${BEAT_TOLERANCE_MAX_SEC}s (disclosed planning max) — every cut would count as on-beat`); ok = false;
    }
    if (opts.targetDurationSec !== undefined && (!finite(opts.targetDurationSec) || opts.targetDurationSec <= 0)) {
      blocks.push(`targetDurationSec ${String(opts.targetDurationSec)} is not finite positive — planner returns ok:true with zero/negative total`); ok = false;
    }
    for (const r of opts.templateRhythmSec ?? []) {
      if (!finite(r) || r <= 0) { blocks.push(`templateRhythmSec entry ${String(r)} is not finite positive — fallback rhythm silently ignores it`); ok = false; }
    }
    ok = bpmOk(beatMap?.bpm, 'beatMap.bpm') && ok;
    if (beatMap?.dropSec !== undefined && beatMap.dropSec !== null
      && (!finite(beatMap.dropSec) || beatMap.dropSec < 0 || (total > 0 && beatMap.dropSec > total))) {
      blocks.push(`beatMap.dropSec ${String(beatMap.dropSec)} is outside the ${total}s timeline`); ok = false;
    }
    if (ok) {
      beatPlan = planBeatSyncCut(clips, beatMap, opts);
      if (!beatPlan.ok) blocks.push(...beatPlan.errors.map((e) => `beat plan: ${e}`));
      disclosures.push(...beatPlan.disclosures);
    }
  }

  if (input.sound) {
    const s = input.sound; let ok = true;
    if (!Number.isInteger(s.sceneCount) || s.sceneCount < 0) { blocks.push(`sound sceneCount ${String(s.sceneCount)} is not a non-negative integer — floor audit passes on NaN counts`); ok = false; }
    if (!Number.isInteger(s.soundCueCount) || s.soundCueCount < 0) { blocks.push(`sound soundCueCount ${String(s.soundCueCount)} is not a non-negative integer`); ok = false; }
    if (ok && s.soundCueCount > s.sceneCount) { blocks.push(`sound cues ${s.soundCueCount} exceed scenes ${s.sceneCount} — count is corrupt, not "extra coverage"`); ok = false; }
    ok = bpmOk(s.bpm, 'sound bpm') && ok;
    ok = gainOk(s.duckGain, 'sound duckGain') && ok;
    ok = gainOk(s.arrangeEnvelopeGain, 'sound arrangeEnvelopeGain') && ok;
    if (s.reelDurationSec !== undefined && s.reelDurationSec !== null
      && (!finite(s.reelDurationSec) || s.reelDurationSec <= 0)) {
      blocks.push(`sound reelDurationSec ${String(s.reelDurationSec)} is not finite positive`); ok = false;
    }
    if (ok) {
      soundAudit = auditSoundPlan(s);
      if (!soundAudit.pass) blocks.push(...soundAudit.issues.map((i) => `sound floor: ${i}`));
    }
  }

  if (input.ducking) {
    const d = input.ducking; let ok = true;
    ok = gainOk(d.renderGain, 'ducking renderGain') && ok;
    ok = gainOk(d.arrangeEnvelopeGain, 'ducking arrangeEnvelopeGain') && ok;
    if (d.rampMs !== undefined && (!finite(d.rampMs) || d.rampMs < 0 || d.rampMs > 1000)) {
      blocks.push(`ducking rampMs ${String(d.rampMs)} outside 0-1000ms (disclosed planning range)`); ok = false;
    }
    if (finite(d.reelDurationSec) && d.voiceWindows) {
      for (const w of d.voiceWindows) {
        if (!finite(w?.startSec) || !finite(w?.endSec) || w.startSec < 0 || w.endSec <= w.startSec || w.endSec > (d.reelDurationSec as number)) {
          blocks.push(`voice window ${String(w?.startSec)}-${String(w?.endSec)}s is outside the ${d.reelDurationSec}s reel — coverage share would be inflated`);
          ok = false;
        }
      }
    }
    if (ok) {
      duckingAudit = auditDuckingPlan(d);
      if (duckingAudit.verdict === 'fail') blocks.push(...duckingAudit.issues.map((i) => `ducking: ${i}`));
      else if (duckingAudit.verdict === 'unmeasured') warnings.push(`ducking unmeasured: ${duckingAudit.issues.join('; ')}`);
    }
  }

  if (!input.beat && !input.sound && !input.ducking) blocks.push('no beat, sound or ducking plan supplied — nothing to audit');
  const verdict = verdictOf(blocks, warnings);
  return {
    verdict, blocks, warnings, beatPlan, disclosures, soundAudit, duckingAudit,
    disclosure:
      `Beat/sound-plan integrity ${verdict.toUpperCase()}: corrupt options/counts/gains block before the ` +
      'planners run, so ok/pass can never be produced from NaN. ' + QUOTA_NOTE + ' ' + APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 4. Stock-licence snapshot integrity                                 */
/* ------------------------------------------------------------------ */

export interface LicenceSceneLike {
  sceneNumber: number;
  visualSourceType: string;
  fallbackRung?: string;
  visualAssetId?: string | null;
}
export interface StockLicenceSnapshotAudit {
  verdict: Verdict;
  blocks: string[];
  warnings: string[];
  neededScenes: number[];
  /** Unknown-licence share over NEEDED scenes; null when none needed. */
  unknownShareOverNeeded: number | null;
  disclosure: string;
}

export function auditStockLicenceSnapshotIntegrity(input: {
  scenes: readonly LicenceSceneLike[];
  picks?: readonly StockLicencePickRecord[] | null;
  mode?: 'personal' | 'agency';
}): StockLicenceSnapshotAudit {
  const blocks: string[] = [];
  const warnings: string[] = [];
  const mode = input.mode ?? 'agency';
  const needed = (input.scenes ?? []).filter((s) => sceneNeedsLicenceRecord(s as unknown as ReelScene));
  const neededNumbers = needed.map((s) => s.sceneNumber);

  for (const s of input.scenes ?? []) {
    if (!neededNumbers.includes(s.sceneNumber) && s.visualAssetId) {
      warnings.push(
        `scene ${s.sceneNumber}: carries visualAssetId but source type "${s.visualSourceType}"` +
        `${s.fallbackRung ? ` / rung "${s.fallbackRung}"` : ''} is not a recognised stock/third-party class — ` +
        'licence record may be missing by misclassification (case variants included); classify it before approval',
      );
    }
  }

  if (!input.picks) {
    if (needed.length) blocks.push(`no stock licence snapshot: ${needed.length} stock/third-party scene(s) licence-unrecorded (fail-closed, not backfilled)`);
    return {
      verdict: verdictOf(blocks, warnings), blocks, warnings, neededScenes: neededNumbers,
      unknownShareOverNeeded: needed.length ? 1 : null,
      disclosure: 'Licence snapshot integrity: absence is never read as licensed. ' + QUOTA_NOTE + ' ' + APPROVAL_GATE_NOTE,
    };
  }

  const byScene = new Map<number, StockLicencePickRecord>();
  for (const p of input.picks) {
    if (!Number.isInteger(p?.sceneNumber) || p.sceneNumber < 1) { blocks.push(`pick with corrupt sceneNumber ${String(p?.sceneNumber)}`); continue; }
    if (byScene.has(p.sceneNumber)) blocks.push(`duplicate licence pick for scene ${p.sceneNumber} — which record governs is ambiguous`);
    else byScene.set(p.sceneNumber, p);
    if (!neededNumbers.includes(p.sceneNumber)) {
      warnings.push(`pick for scene ${p.sceneNumber} is not a needed stock scene — excluded from the unknown-share denominator so extra picks cannot dilute it`);
    }
    // Flags are recomputed from the label; stored flags are never trusted.
    const restrictions = licenceRestrictions(p.licence);
    const commercial = commercialAllowedForLicence(p.licence);
    // Batch40: an overlong label is corrupt data, not a licence —
    // it must never be truncated at the cap, which could cut a
    // restrictive tail off a permissive head. Hard block in every
    // mode (batch29Wiring marker), counted unknown below.
    if (isOverlongStockLicenceLabel(p.licence)) {
      blocks.push(
        `scene ${p.sceneNumber}: licence label over ${STOCK_LICENCE_LABEL_MAX_CHARS} chars — ` +
        'rejected as licence unknown, never truncated (restrictive tail must not be cut away)',
      );
    }
    if (p.licenceUnknown !== restrictions.unknown || p.nonCommercial !== restrictions.nonCommercial
      || p.noDerivatives !== restrictions.noDerivatives || p.commercialAllowed !== commercial) {
      blocks.push(
        `scene ${p.sceneNumber}: stored licence flags disagree with label "${isOverlongStockLicenceLabel(p.licence) ? '(overlong label)' : p.licence}" ` +
        `(stored unknown=${p.licenceUnknown} commercial=${p.commercialAllowed}; recomputed unknown=${restrictions.unknown} commercial=${commercial}) — tampered or stale snapshot`,
      );
    }
    if (p.sourcePageUrl && !/^https:\/\//i.test(p.sourcePageUrl)) {
      warnings.push(`scene ${p.sceneNumber}: sourcePageUrl is not https — do not render it as a clickable provenance link`);
    }
  }

  let unknownNeeded = 0;
  for (const s of needed) {
    const pick = byScene.get(s.sceneNumber);
    if (!pick) { blocks.push(`scene ${s.sceneNumber}: stock/third-party scene missing a licence pick record`); unknownNeeded += 1; continue; }
    const restrictions = licenceRestrictions(pick.licence);
    const overlong = isOverlongStockLicenceLabel(pick.licence);
    // Display only: never echo a hostile overlong label whole.
    const shownLicence = overlong ? '(overlong label rejected as unknown)' : pick.licence;
    if (restrictions.unknown || overlong) {
      unknownNeeded += 1;
      const msg = `scene ${s.sceneNumber}: licence unknown — never upgraded, never commercial`;
      if (mode === 'agency') blocks.push(msg); else warnings.push(`${msg} (personal attestation lane)`);
    }
    if (restrictions.nonCommercial) {
      const msg = `scene ${s.sceneNumber}: non-commercial licence "${shownLicence}"`;
      if (mode === 'agency') blocks.push(msg); else warnings.push(msg);
    }
    if (restrictions.noDerivatives) {
      const msg = `scene ${s.sceneNumber}: no-derivatives licence "${shownLicence}" — a reel edit is a derivative`;
      if (mode === 'agency') blocks.push(msg); else warnings.push(msg);
    }
  }

  const verdict = verdictOf(blocks, warnings);
  return {
    verdict, blocks, warnings, neededScenes: neededNumbers,
    unknownShareOverNeeded: needed.length ? unknownNeeded / needed.length : null,
    disclosure:
      `Licence snapshot integrity ${verdict.toUpperCase()} (${mode}): flags recomputed from labels, unknown share ` +
      'measured over needed scenes only. Surfaces records, never clears rights. ' + QUOTA_NOTE + ' ' + APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 5. WAV / normalize / remote-media intake integrity                  */
/* ------------------------------------------------------------------ */

/** Planning defaults, disclosed: pipeline voice/BGM WAV expectations. */
export const WAV_SAMPLE_RATE_RANGE: readonly [number, number] = [8000, 192000];
export const WAV_MAX_CHANNELS = 2;

export interface WavHeaderAudit {
  verdict: Verdict;
  blocks: string[];
  warnings: string[];
  sampleRate: number | null;
  channels: number | null;
  durationSec: number | null;
  disclosure: string;
}

export function auditWavHeader(bytes: Uint8Array): WavHeaderAudit {
  const blocks: string[] = [];
  const warnings: string[] = [];
  const done = (sampleRate: number | null = null, channels: number | null = null, durationSec: number | null = null): WavHeaderAudit => ({
    verdict: verdictOf(blocks, warnings), blocks, warnings, sampleRate, channels, durationSec,
    disclosure:
      'WAV header audit: fmt must precede data and describe the data actually present; ' +
      'sample rate/channels are never invented. ' + QUOTA_NOTE + ' ' + APPROVAL_GATE_NOTE,
  });
  if (!(bytes instanceof Uint8Array) || bytes.length < 44) { blocks.push('WAV shorter than a 44-byte header'); return done(); }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') { blocks.push('not a RIFF/WAVE file'); return done(); }

  let fmt: { format: number; channels: number; sampleRate: number; byteRate: number; blockAlign: number; bits: number } | null = null;
  let data: { offset: number; declared: number; available: number } | null = null;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (id === 'data') {
      if (!fmt) blocks.push('data chunk before any fmt chunk — sample rate/channels would be invented defaults');
      data = { offset: start, declared: size, available: bytes.length - start };
      break;
    }
    if (id === 'fmt ') {
      if (size < 16 || start + 16 > bytes.length) { blocks.push('fmt chunk truncated'); return done(); }
      fmt = {
        format: view.getUint16(start, true), channels: view.getUint16(start + 2, true),
        sampleRate: view.getUint32(start + 4, true), byteRate: view.getUint32(start + 8, true),
        blockAlign: view.getUint16(start + 12, true), bits: view.getUint16(start + 14, true),
      };
    }
    const advance = 8 + size + (size % 2);
    if (advance <= 8 || offset + advance > bytes.length + 8) { blocks.push(`chunk "${id}" declares ${size} bytes beyond the file`); return done(); }
    offset += advance;
  }
  if (!fmt) blocks.push('no fmt chunk — format is unmeasured, not assumed PCM16 24kHz mono');
  if (!data) blocks.push('no data chunk');
  if (!fmt || !data) return done();

  if (fmt.format !== 1) blocks.push(`audio format ${fmt.format} is not PCM (1)`);
  if (fmt.bits !== 16) blocks.push(`bitsPerSample ${fmt.bits} is not 16`);
  if (fmt.channels < 1 || fmt.channels > WAV_MAX_CHANNELS) blocks.push(`channels ${fmt.channels} outside 1-${WAV_MAX_CHANNELS} (disclosed pipeline expectation)`);
  if (fmt.sampleRate < WAV_SAMPLE_RATE_RANGE[0] || fmt.sampleRate > WAV_SAMPLE_RATE_RANGE[1]) {
    blocks.push(`sampleRate ${fmt.sampleRate} outside ${WAV_SAMPLE_RATE_RANGE[0]}-${WAV_SAMPLE_RATE_RANGE[1]} (disclosed planning range) — duration/loudness maths would be nonsense`);
  }
  const expectedBlockAlign = fmt.channels * 2;
  if (fmt.blockAlign !== expectedBlockAlign) warnings.push(`blockAlign ${fmt.blockAlign} != channels*2 (${expectedBlockAlign}) — header is inconsistent`);
  if (fmt.byteRate !== fmt.sampleRate * expectedBlockAlign) warnings.push(`byteRate ${fmt.byteRate} != sampleRate*blockAlign (${fmt.sampleRate * expectedBlockAlign}) — header is inconsistent`);
  if (data.declared > data.available) {
    blocks.push(`data chunk declares ${data.declared} bytes but only ${data.available} are present — truncated file, silently shortened by the legacy parser`);
  }
  const usable = Math.min(data.declared, data.available);
  if (usable < 2) blocks.push('data chunk carries no samples');
  if (expectedBlockAlign > 0 && usable % expectedBlockAlign !== 0) warnings.push('data size is not frame-aligned — trailing partial frame');
  const durationSec = blocks.length ? null
    : Math.round((usable / expectedBlockAlign / fmt.sampleRate) * 1000) / 1000;
  return done(fmt.sampleRate, fmt.channels, durationSec);
}

export interface NormalizeParamsAudit { verdict: Verdict; blocks: string[]; warnings: string[]; disclosure: string }

/** Planning ranges, disclosed, around the -19 dBFS RMS / -1.5 dBFS defaults. */
export function auditNormalizeParams(input: { targetRmsDb?: number; peakCeilingDb?: number }): NormalizeParamsAudit {
  const blocks: string[] = [];
  const warnings: string[] = [];
  const target = input.targetRmsDb ?? -19.0;
  const ceiling = input.peakCeilingDb ?? -1.5;
  if (!finite(target) || target < -40 || target > -6) {
    blocks.push(`targetRmsDb ${String(input.targetRmsDb)} outside -40..-6 dBFS — NaN here silences the voice while reporting normalized:true`);
  }
  if (!finite(ceiling) || ceiling < -12 || ceiling > 0) {
    blocks.push(`peakCeilingDb ${String(input.peakCeilingDb)} outside -12..0 dBFS — a positive ceiling breaks the no-clipping guarantee`);
  }
  if (finite(target) && finite(ceiling) && target >= ceiling) {
    blocks.push(`target RMS ${target} dBFS is at/above the peak ceiling ${ceiling} dBFS — limiter would crush the whole take`);
  }
  return {
    verdict: verdictOf(blocks, warnings), blocks, warnings,
    disclosure: 'Normalize params audit: corrupt targets block before any sample is touched. ' + QUOTA_NOTE + ' ' + APPROVAL_GATE_NOTE,
  };
}

export interface RemoteMediaUrlAudit {
  verdict: Verdict;
  blocks: string[];
  warnings: string[];
  /** Always false here: DNS resolution/pinning is a server step, never assumed. */
  fetchReady: false;
  requiredVerification: string;
  disclosure: string;
}

function ipv4BlockReason(host: string): string | null {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if ([a, b, Number(m[3]), Number(m[4])].some((n) => n > 255)) return 'malformed IPv4 literal';
  if (a === 0) return '0.0.0.0/8 "this host" range';
  if (a === 10) return 'RFC1918 private 10/8';
  if (a === 127) return 'loopback 127/8';
  if (a === 169 && b === 254) return 'link-local / cloud-metadata 169.254/16';
  if (a === 172 && b >= 16 && b <= 31) return 'RFC1918 private 172.16/12';
  if (a === 192 && b === 168) return 'RFC1918 private 192.168/16';
  if (a === 100 && b >= 64 && b <= 127) return 'CGNAT shared-address 100.64/10';
  if (a === 192 && b === 0) return '192.0.0/24 special-purpose';
  if (a === 198 && (b === 18 || b === 19)) return 'benchmarking 198.18/15';
  if (a >= 224 && a <= 239) return 'multicast 224/4';
  if (a >= 240) return 'reserved/broadcast 240/4';
  return null;
}

export function auditRemoteMediaUrl(rawUrl: string): RemoteMediaUrlAudit {
  const blocks: string[] = [];
  const warnings: string[] = [];
  const requiredVerification =
    'Resolve DNS server-side, reject any private/reserved answer, pin the validated address for the fetch, ' +
    'and re-run this audit on every redirect — a hostname check alone never proves where the fetch lands.';
  const done = (): RemoteMediaUrlAudit => ({
    verdict: verdictOf(blocks, warnings), blocks, warnings, fetchReady: false, requiredVerification,
    disclosure:
      'Remote-media URL audit: pass means "no block found in the URL text", never "safe to fetch". ' +
      QUOTA_NOTE + ' ' + APPROVAL_GATE_NOTE,
  });
  let parsed: URL;
  try { parsed = new URL(rawUrl); } catch { blocks.push('unparseable URL'); return done(); }
  if (parsed.protocol !== 'https:') blocks.push(`protocol "${parsed.protocol}" is not https`);
  if (parsed.username || parsed.password) blocks.push('URL carries credentials');
  const host = parsed.hostname.toLowerCase();
  if (!host) blocks.push('empty host');
  if (host.includes(':')) blocks.push('IPv6 literal host — not parsed/validated here, blocked rather than assumed public');
  const bare = host.replace(/\.$/, '');
  if (bare === 'localhost' || bare.endsWith('.localhost')) blocks.push(`host "${host}" is localhost (incl. subdomains/trailing dot)`);
  if (bare.endsWith('.local') || bare.endsWith('.internal') || bare.endsWith('.home.arpa')) blocks.push(`host "${host}" is a local/internal name`);
  if (host.endsWith('.') && bare !== 'localhost') warnings.push('trailing-dot host — resolver behaviour varies; normalise before fetching');
  if (host.includes('_')) warnings.push('underscore in hostname — not a valid DNS label; some resolvers treat it unexpectedly');
  const ipReason = ipv4BlockReason(bare);
  if (ipReason) blocks.push(`host ${bare} is in the ${ipReason}`);
  if (parsed.port && parsed.port !== '443') warnings.push(`non-standard port ${parsed.port} — confirm this is a media origin, not an internal service`);
  return done();
}
