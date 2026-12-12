import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile, execFileSync } from 'child_process';
import { promisify } from 'util';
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
import { buildAssSubtitleForRun, captionLayoutForFrame } from '../src/lib/assBuilder';
import { KARAOKE_STYLES, createDefaultBrandKit, sanitizeBrandKit } from '../src/lib/desktopFeatures';
import { getTransitionDurationSec } from '../src/lib/editingEffects';
import { computeMusicDuckingGain } from '../src/lib/mediaSourcing';
import { measureLoudnessWithFfmpeg, measureLoudnessWithFfmpegAsync, type LoudnessResult } from './loudnessMeasure';
import { compileEditPlan } from '../src/lib/editPlan';
import { resolveMediaPath } from './stockMedia';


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
  const node = run.editPlan?.scenes.flatMap((sc) => sc.techniques).find((t) => t.techniqueId === 'seamless-loop')
    ?? run.editPlan?.globalTechniques?.find((t) => t.techniqueId === 'seamless-loop');
  const enabled = sceneCount >= 2 && totalDurationSec > 2 && (run.loopStrategy === 'seamless_loop' || Boolean(node));
  const rawBlend = Number((node?.params as any)?.blendSec ?? 0.4);
  const blendSec = enabled ? Math.min(0.6, Math.max(0.2, Number.isFinite(rawBlend) ? rawBlend : 0.4)) : 0;
  return { enabled, blendSec, offsetSec: Math.max(0, Math.round((totalDurationSec - blendSec) * 1000) / 1000) };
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
  passed: boolean;
  notes: string[];
}

/** Parse ffprobe JSON (streams+format) into QA fields. Pure. */
export function parseRenderProbeJson(raw: string): Omit<ServerRenderQa, 'measuredLufs'|'measuredTruePeakDb'|'loudnessWithinTolerance'|'passed'|'notes'> {
  const parsed = JSON.parse(raw) as {
    streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>;
    format?: { duration?: string };
  };
  const video = parsed.streams?.find((st) => st.codec_type === 'video');
  const audio = parsed.streams?.find((st) => st.codec_type === 'audio');
  const dur = Number(parsed.format?.duration);
  return {
    width: Number(video?.width || 0),
    height: Number(video?.height || 0),
    durationSec: Number.isFinite(dur) && dur > 0 ? Math.round(dur * 100) / 100 : null,
    videoCodec: video?.codec_name ?? null,
    audioCodec: audio?.codec_name ?? null,
    hasAudio: Boolean(audio),
  };
}

/** Post-render QA: probe what was actually written (dims/codec/duration/
 * audio) and measure integrated LUFS with loudnorm analysis. Throws on
 * wrong dims/codec/duration or lost audio; LUFS is reported measured. */
export function probeServerRenderOutput(
  filePath: string,
  expected: { totalDurationSec: number; expectAudio: boolean; width?: number; height?: number }
): ServerRenderQa {
  const raw = execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration',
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
    throw new Error(`Server render QA failed: video codec ${probe.videoCodec ?? 'none'}, expected h264.`);
  }
  if (probe.durationSec == null || Math.abs(probe.durationSec - expected.totalDurationSec) > 0.75) {
    throw new Error(`Server render QA failed: rendered duration ${probe.durationSec ?? 'unknown'}s, expected about ${expected.totalDurationSec}s.`);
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
    measuredLufs == null ? null : Math.abs(measuredLufs - SERVER_RENDER_TARGET_LUFS) <= 2.5;
  if (loudnessWithinTolerance === false) {
    notes.push(`Measured ${measuredLufs} LUFS is outside ±2.5 LU of the ${SERVER_RENDER_TARGET_LUFS} LUFS target.`);
  }
  return {
    ...probe, measuredLufs, measuredTruePeakDb, loudnessWithinTolerance,
    passed: loudnessWithinTolerance !== false, notes,
  };
}

/** Async probe QA: ffprobe + loudness without blocking the event loop. */
export async function probeServerRenderOutputAsync(
  filePath: string,
  expected: { totalDurationSec: number; expectAudio: boolean; width?: number; height?: number }
): Promise<ServerRenderQa> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v','error','-show_entries','stream=codec_type,codec_name,width,height:format=duration','-of','json',filePath,
  ], { timeout: 15_000, maxBuffer: 4*1024*1024 });
  const probe = parseRenderProbeJson(stdout);
  const notes: string[] = [];
  const expW = expected.width ?? SERVER_RENDER_WIDTH;
  const expH = expected.height ?? SERVER_RENDER_HEIGHT;
  if (probe.width !== expW || probe.height !== expH) throw new Error(`Server render QA failed: rendered ${probe.width}x${probe.height}, expected ${expW}x${expH}.`);
  if (probe.videoCodec !== 'h264') throw new Error(`Server render QA failed: video codec ${probe.videoCodec ?? 'none'}, expected h264.`);
  if (probe.durationSec == null || Math.abs(probe.durationSec - expected.totalDurationSec) > 0.75) throw new Error(`Server render QA failed: rendered duration ${probe.durationSec ?? 'unknown'}s, expected about ${expected.totalDurationSec}s.`);
  if (expected.expectAudio && !probe.hasAudio) throw new Error('Server render QA failed: audio track was lost in the render.');
  let measuredLufs: number|null = null; let measuredTruePeakDb: number|null = null;
  if (probe.hasAudio) {
    const loud = await measureLoudnessWithFfmpegAsync(filePath, 'rendered mix');
    if (loud.measurement) { measuredLufs = loud.measurement.integratedLufs; measuredTruePeakDb = loud.measurement.truePeakDb; }
    else notes.push(loud.note);
  } else notes.push('No audio track (text-led / no music); no LUFS claimed.');
  const loudnessWithinTolerance = measuredLufs == null ? null : Math.abs(measuredLufs - SERVER_RENDER_TARGET_LUFS) <= 2.5;
  if (loudnessWithinTolerance === false) notes.push(`Measured ${measuredLufs} LUFS is outside ±2.5 LU of the ${SERVER_RENDER_TARGET_LUFS} LUFS target.`);
  return { ...probe, measuredLufs, measuredTruePeakDb, loudnessWithinTolerance, passed: loudnessWithinTolerance !== false, notes };
}

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
const FPS = 25;

interface ResolvedSceneMedia {
  sceneIndex: number;
  durationSec: number;
  transitionIn: SceneTransitionType;
  kenBurnsPreset: KenBurnsPreset;
  punchInAtSec: number | null;
  filePath: string;
  isVideo: boolean;
  /** No footage fits this scene — render a plain matte; the caption is the scene. */
  isTextCard: boolean;
}

export function resolveLocalMediaFile(
  creatorId: string,
  mediaUrl: string | undefined,
  tempDir: string,
  idx: number
): { filePath: string; isVideo: boolean } | null {
  if (!mediaUrl) return null;

  const imgPrefix = `/api/creators/${creatorId}/images/`;
  if (mediaUrl.startsWith(imgPrefix)) {
    const fileName = mediaUrl.slice(imgPrefix.length);
    if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) return null;
    const p = path.resolve(DATA_ROOT, creatorId, 'images', fileName);
    if (!p.startsWith(path.resolve(DATA_ROOT, creatorId, 'images') + path.sep)) return null;
    if (fs.existsSync(p)) return { filePath: p, isVideo: false };
    return null;
  }

  const vidPrefix = `/api/creators/${creatorId}/videos/`;
  if (mediaUrl.startsWith(vidPrefix)) {
    const fileName = mediaUrl.slice(vidPrefix.length);
    if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) return null;
    const p = path.resolve(DATA_ROOT, creatorId, 'videos', fileName);
    if (!p.startsWith(path.resolve(DATA_ROOT, creatorId, 'videos') + path.sep)) return null;
    if (fs.existsSync(p)) {
      const lower = fileName.toLowerCase();
      return { filePath: p, isVideo: !lower.endsWith('.png') && !lower.endsWith('.jpg') && !lower.endsWith('.webp') };
    }
    return null;
  }

  // Stock downloads and sourced clips land under media/ (see
  // stockMedia.resolveMediaPath); without this prefix every reel with
  // stock visuals failed server render (live test, 12 Dec 2026).
  const mediaPrefix = `/api/creators/${creatorId}/media/`;
  if (mediaUrl.startsWith(mediaPrefix)) {
    const fileName = mediaUrl.slice(mediaPrefix.length);
    if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) return null;
    const p = path.resolve(DATA_ROOT, creatorId, 'media', fileName);
    if (!p.startsWith(path.resolve(DATA_ROOT, creatorId, 'media') + path.sep)) return null;
    if (fs.existsSync(p)) {
      const lower = fileName.toLowerCase();
      const isImage = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].some((e) => lower.endsWith(e));
      return { filePath: p, isVideo: !isImage };
    }
    return null;
  }

  const audPrefix = `/api/creators/${creatorId}/audio/`;
  if (mediaUrl.startsWith(audPrefix)) {
    const fileName = mediaUrl.slice(audPrefix.length);
    if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) return null;
    const p = path.resolve(DATA_ROOT, creatorId, 'audio', fileName);
    if (!p.startsWith(path.resolve(DATA_ROOT, creatorId, 'audio') + path.sep)) return null;
    if (fs.existsSync(p)) return { filePath: p, isVideo: false };
    return null;
  }

  // Support embedded data:image/... references by decoding into tempDir
  const dataMatch = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(mediaUrl);
  if (dataMatch) {
    const ext = dataMatch[1] === 'jpeg' ? 'jpg' : dataMatch[1];
    const tmpImg = path.join(tempDir, `scene-${idx}.${ext}`);
    fs.writeFileSync(tmpImg, Buffer.from(dataMatch[2], 'base64'));
    return { filePath: tmpImg, isVideo: false };
  }

  return null;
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

function buildZoompanFilterForImage(params: {
  preset: KenBurnsPreset;
  clipDurationSec: number;
  punchInAtSec: number | null;
  width?: number;
  height?: number;
}): string {
  const W = params.width ?? SERVER_RENDER_WIDTH;
  const H = params.height ?? SERVER_RENDER_HEIGHT;
  const frames = Math.max(25, Math.round(params.clipDurationSec * FPS));
  const denom = Math.max(1, frames - 1);
  const punchExpr =
    typeof params.punchInAtSec === 'number' && Number.isFinite(params.punchInAtSec)
      ? `+if(between(on/${FPS},${params.punchInAtSec.toFixed(2)},${(params.punchInAtSec + 0.36).toFixed(2)}),0.10*(1-(on/${FPS}-${params.punchInAtSec.toFixed(2)})/0.36),0)`
      : '';

  let zExpr = `1.04+0.14*(on/${denom})${punchExpr}`;
  let xExpr = 'iw/2-(iw/zoom/2)';
  let yExpr = 'ih/2-(ih/zoom/2)';

  switch (params.preset) {
    case 'zoom_out_center':
      zExpr = `1.18-0.12*(on/${denom})${punchExpr}`;
      break;
    case 'pan_left_to_right':
      zExpr = `1.14${punchExpr}`;
      xExpr = `(iw-iw/zoom)*(0.12+0.76*(on/${denom}))`;
      break;
    case 'pan_right_to_left':
      zExpr = `1.14${punchExpr}`;
      xExpr = `(iw-iw/zoom)*(0.88-0.76*(on/${denom}))`;
      break;
    case 'zoom_in_top':
      zExpr = `1.06+0.12*(on/${denom})${punchExpr}`;
      yExpr = `(ih-ih/zoom)*(0.18+0.22*(on/${denom}))`;
      break;
    case 'zoom_in_bottom':
      zExpr = `1.06+0.12*(on/${denom})${punchExpr}`;
      yExpr = `(ih-ih/zoom)*(0.82-0.22*(on/${denom}))`;
      break;
    case 'zoom_in_center':
    default:
      break;
  }

  return `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,zoompan=z='${zExpr}':x='${xExpr}':y='${yExpr}':d=${frames}:s=${W}x${H}:fps=${FPS},format=yuv420p,setsar=1`;
}

function buildMotionCropForVideo(params: {
  preset: KenBurnsPreset;
  clipDurationSec: number;
  punchInAtSec: number | null;
  width?: number;
  height?: number;
}): string {
  const W = params.width ?? SERVER_RENDER_WIDTH;
  const H = params.height ?? SERVER_RENDER_HEIGHT;
  const dur = Math.max(1, params.clipDurationSec).toFixed(2);
  const punchExpr =
    typeof params.punchInAtSec === 'number' && Number.isFinite(params.punchInAtSec)
      ? `+if(between(t,${params.punchInAtSec.toFixed(2)},${(params.punchInAtSec + 0.36).toFixed(2)}),0.10*(1-(t-${params.punchInAtSec.toFixed(2)})/0.36),0)`
      : '';

  let zExpr = `1.04+0.12*(t/${dur})${punchExpr}`;
  let xFrac = '0.5';
  let yFrac = '0.5';

  switch (params.preset) {
    case 'zoom_out_center':
      zExpr = `1.16-0.10*(t/${dur})${punchExpr}`;
      break;
    case 'pan_left_to_right':
      zExpr = `1.12${punchExpr}`;
      xFrac = `(0.15+0.70*(t/${dur}))`;
      break;
    case 'pan_right_to_left':
      zExpr = `1.12${punchExpr}`;
      xFrac = `(0.85-0.70*(t/${dur}))`;
      break;
    case 'zoom_in_top':
      zExpr = `1.06+0.10*(t/${dur})${punchExpr}`;
      yFrac = `(0.2+0.25*(t/${dur}))`;
      break;
    case 'zoom_in_bottom':
      zExpr = `1.06+0.10*(t/${dur})${punchExpr}`;
      yFrac = `(0.8-0.25*(t/${dur}))`;
      break;
    case 'zoom_in_center':
    default:
      break;
  }

  // Note: FFmpeg crop uses `w`, `h`, `x`, `y`; use ih/iw expressions cleanly
  const wExpr = `iw/(${zExpr})`;
  const hExpr = `ih/(${zExpr})`;
  const xExpr = `(iw-(${wExpr}))*${xFrac}`;
  const yExpr = `(ih-(${hExpr}))*${yFrac}`;

  return `fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,crop=w='${wExpr}':h='${hExpr}':x='${xExpr}':y='${yExpr}',scale=${W}:${H}:flags=bilinear,format=yuv420p,setsar=1`;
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
 * caption text is the spoken subtitle at 88% height, so the band sits
 * behind that — and is omitted entirely when the karaoke style shows
 * no spoken subtitle (or no scene has a spoken line), instead of
 * floating empty mid-frame (12 Dec 2026 live render defect).
 */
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
  }).backing;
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
}): Promise<{
  mediaUrl: string;
  filename: string;
  sizeBytes: number;
  totalDurationSec: number;
  transitionsUsed: SceneTransitionType[];
  captionAnimationDefault: CaptionAnimationStyleId;
  format: 'mp4';
  width: number;
  height: number;
  loopBlendSec: number;
  editPlanExecution: EditPlanExecutionReport;
  qa: ServerRenderQa;
  /** Pre-mix loudnorm measurement of each audio source; null = absent/unmeasurable. */
  sourceLoudness: { voice: LoudnessResult; music: LoudnessResult };
}> {
  const { workspace, run } = params;
  const renderW = params.width ?? SERVER_RENDER_WIDTH;
  const renderH = params.height ?? SERVER_RENDER_HEIGHT;
  const editPlanExecution = planEditPlanRenderExecution(run);
  if (!run.scenes || run.scenes.length === 0) {
    throw new Error('Cannot render MP4: this run has 0 scenes.');
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), `proofcut-${run.id}-`));
  try {
    const resolvedScenes: ResolvedSceneMedia[] = run.scenes.map((sc, idx) => {
      // Text-card scenes carry no file by design: the caption itself is the scene.
      // They render on a plain matte (lavfi color input) instead of failing loudly.
      if (sc.visualSourceType === 'text_card' || sc.fallbackRung === 'text_card') {
        return {
          sceneIndex: idx,
          durationSec: Math.max(0.8, Number(sc.durationSec || 4)), // floor below fastest measured pacing (1.2-1.4s/shot) so learned pacing survives render
          transitionIn:
            params.transitionOverride ?? editPlanExecution.transitionBySceneIndex[idx] ?? sc.transitionIn ?? run.recipe?.edit.transitionSet[0] ?? 'crossfade',
          kenBurnsPreset: editPlanExecution.kenBurnsBySceneIndex[idx] ?? sc.kenBurnsPreset ?? 'zoom_in_center',
          punchInAtSec: null,
          filePath: '',
          isVideo: false,
          isTextCard: true,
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
        durationSec: Math.max(0.8, Number(sc.durationSec || 4)), // floor below fastest measured pacing (1.2-1.4s/shot) so learned pacing survives render
        transitionIn:
          params.transitionOverride ?? editPlanExecution.transitionBySceneIndex[idx] ?? sc.transitionIn ?? run.recipe?.edit.transitionSet[0] ?? 'crossfade',
        kenBurnsPreset: editPlanExecution.kenBurnsBySceneIndex[idx] ?? sc.kenBurnsPreset ?? 'zoom_in_center',
        punchInAtSec: typeof sc.punchInAtSec === 'number' ? sc.punchInAtSec : null,
        filePath: found.filePath,
        isVideo: found.isVideo,
        isTextCard: false,
      };
    });

    const totalDurationSec =
      Math.round(resolvedScenes.reduce((acc, s) => acc + s.durationSec, 0) * 100) / 100;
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
    });
    const assPath = path.join(tempDir, 'captions.ass');
    fs.writeFileSync(assPath, assContent, 'utf8');

    // 2. Write optional voice WAV & resolve optional music file
    let voicePath: string | null = null;
    if (run.audioWavBase64 && run.audioWavBase64.length > 80) {
      voicePath = path.join(tempDir, 'voice.wav');
      fs.writeFileSync(voicePath, Buffer.from(run.audioWavBase64, 'base64'));
    }

    let musicPath: string | null = null;
    if (params.includeMusic !== false && run.licensedMusicAssetId) {
      const mat = workspace.materials.find((m) => m.id === run.licensedMusicAssetId);
      const resolvedMusic = resolveLocalMediaFile(workspace.id, mat?.mediaUrl, tempDir, 99);
      if (resolvedMusic) {
        musicPath = resolvedMusic.filePath;
      }
    }

    // Rapid Numbered List card overlays: one upper-right card image per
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

    // 3. Build FFmpeg inputs + complex filtergraph
    const ffmpegArgs: string[] = ['-y', '-v', 'error'];
    const clipPaddedDurations: number[] = resolvedScenes.map((sc, i) => {
      const nextOverlap =
        i < resolvedScenes.length - 1
          ? getTransitionDurationSec(resolvedScenes[i + 1].transitionIn)
          : 0;
      const loopPad = i === resolvedScenes.length - 1 ? loopPlan.blendSec : 0;
      return Math.round((sc.durationSec + nextOverlap + loopPad) * 1000) / 1000;
    });

    resolvedScenes.forEach((sc, i) => {
      const clipDur = clipPaddedDurations[i];
      if (sc.isTextCard) {
        // Plain matte for the text card — the ASS captions carry the motion.
        ffmpegArgs.push('-f', 'lavfi', '-t', String(clipDur), '-i', `color=c=0x0a0a0a:s=${renderW}x${renderH}:r=${FPS}`);
      } else if (sc.isVideo) {
        ffmpegArgs.push('-stream_loop', '-1', '-t', String(clipDur), '-i', sc.filePath);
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

    const filterParts: string[] = [];
    resolvedScenes.forEach((sc, i) => {
      const clipDur = clipPaddedDurations[i];
      const vFilter = sc.isTextCard
        ? `fps=${FPS},scale=${renderW}:${renderH},format=yuv420p,setsar=1`
        : sc.isVideo
        ? buildMotionCropForVideo({
            preset: sc.kenBurnsPreset,
            clipDurationSec: clipDur,
            punchInAtSec: sc.punchInAtSec,
            width: renderW, height: renderH,
          })
        : buildZoompanFilterForImage({
            preset: sc.kenBurnsPreset,
            clipDurationSec: clipDur,
            punchInAtSec: sc.punchInAtSec,
            width: renderW, height: renderH,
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

    for (let i = 1; i < resolvedScenes.length; i++) {
      const tr = resolvedScenes[i].transitionIn;
      transitionsUsed.push(tr);
      const transDur = getTransitionDurationSec(tr);
      const xfadeName = mapTransitionToFfmpegXfade(tr);
      const outLabel = `[vx${i}]`;
      filterParts.push(
        `${currentVLabel}[v${i}]xfade=transition=${xfadeName}:duration=${transDur.toFixed(3)}:offset=${offsetCursor.toFixed(3)}${outLabel}`
      );
      currentVLabel = outLabel;
      offsetCursor += resolvedScenes[i].durationSec;
    }

    if (loopPlan.enabled) {
      filterParts.push(
        `${currentVLabel}[vloop]xfade=transition=fade:duration=${loopPlan.blendSec.toFixed(3)}:offset=${loopPlan.offsetSec.toFixed(3)}[vlooped]`
      );
      currentVLabel = '[vlooped]';
      transitionsUsed.push('crossfade');
    }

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

    // Caption backing only — a translucent band behind the actual
    // caption text, NOT a full-frame black scrim. Standard runs keep
    // the mid-frame headline band; rapid-list runs get the band behind
    // the spoken subtitle at 88% height (or no band when no spoken
    // subtitle renders). Alpha capped so footage stays visible.
    const backingAlpha = Math.max(0.12, Math.min(0.30, brandKit.scrimOpacity)).toFixed(2);
    const escapedAss = escapePathForAssFilter(assPath);
    const backing = resolveCaptionBacking({
      run,
      karaokeStyle: params.karaokeStyle,
      brandKit,
      renderW,
      renderH,
    });
    filterParts.push(
      backing
        ? `${currentVLabel}drawbox=x=iw*${backing.xFrac}:y=ih*${backing.yFrac}:w=iw*${backing.wFrac}:h=ih*${backing.hFrac}:color=black@${backingAlpha}:t=fill,ass='${escapedAss}'[vout]`
        : `${currentVLabel}ass='${escapedAss}'[vout]`
    );

    // Audio mix: voiceover 100%, music ducked 20-26 dB under voice (8%) or solo 38%
    let audioOutLabel: string | null = null;
    if (voiceInputIdx >= 0 && musicInputIdx >= 0) {
      const musicGain = computeMusicDuckingGain(true);
      filterParts.push(`[${voiceInputIdx}:a]aresample=48000,volume=1.0[av]`);
      filterParts.push(`[${musicInputIdx}:a]aresample=48000,volume=${musicGain}[am]`);
      filterParts.push(`[av][am]amix=inputs=2:duration=longest:dropout_transition=1,apad,atrim=end=${totalDurationSec},loudnorm=I=${SERVER_RENDER_TARGET_LUFS}:TP=-1:LRA=11,aresample=48000[aout]`);
      audioOutLabel = '[aout]';
    } else if (voiceInputIdx >= 0) {
      filterParts.push(`[${voiceInputIdx}:a]aresample=48000,volume=1.0,apad,atrim=end=${totalDurationSec},loudnorm=I=${SERVER_RENDER_TARGET_LUFS}:TP=-1:LRA=11,aresample=48000[aout]`);
      audioOutLabel = '[aout]';
    } else if (musicInputIdx >= 0) {
      const musicGain = computeMusicDuckingGain(false);
      filterParts.push(`[${musicInputIdx}:a]aresample=48000,volume=${musicGain},apad,atrim=end=${totalDurationSec},loudnorm=I=${SERVER_RENDER_TARGET_LUFS}:TP=-1:LRA=11,aresample=48000[aout]`);
      audioOutLabel = '[aout]';
    }

    const videosDir = path.join(DATA_ROOT, workspace.id, 'videos');
    fs.mkdirSync(videosDir, { recursive: true });
    const filename = `${run.id}-${renderW}x${renderH}.mp4`.replace(/[^a-zA-Z0-9._-]/g, '');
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
      '-movflags', '+faststart',
      '-t',
      String(totalDurationSec),
      outPath
    );

    // Async: encode must not block the event loop (Claude review).
    await execFileAsync('ffmpeg', ffmpegArgs, {
      timeout: serverRenderTimeoutMs(totalDurationSec),
      maxBuffer: 8 * 1024 * 1024,
    });

    // Probe QA on the written file; throws loudly on wrong dims/codec/
    // duration or lost audio instead of handing back a broken export.
    const qa = await probeServerRenderOutputAsync(outPath, {
      totalDurationSec,
      expectAudio: Boolean(audioOutLabel),
      width: renderW,
      height: renderH,
    });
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
      editPlanExecution,
      captionAnimationDefault,
      format: 'mp4',
      width: qa.width,
      height: qa.height,
      loopBlendSec: loopPlan.blendSec,
      qa,
      sourceLoudness,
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
