import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync, spawnSync } from 'child_process';
import type {
  BrandKit,
  CaptionAnimationStyleId,
  CreatorWorkspace,
  KaraokeCaptionStyleId,
  KenBurnsPreset,
  ReelRun,
  SceneTransitionType,
} from '../src/types/studio';
import { buildAssSubtitleForRun } from '../src/lib/assBuilder';
import { createDefaultBrandKit, sanitizeBrandKit } from '../src/lib/desktopFeatures';
import { getTransitionDurationSec } from '../src/lib/editingEffects';
import { computeMusicDuckingGain } from '../src/lib/mediaSourcing';
import { parseLoudnormJson } from '../src/lib/qualityPipeline';
import { compileEditPlan } from '../src/lib/editPlan';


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
  expected: { totalDurationSec: number; expectAudio: boolean }
): ServerRenderQa {
  const raw = execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration',
    '-of', 'json', filePath,
  ], { encoding: 'utf8', timeout: 15_000, stdio: ['ignore', 'pipe', 'pipe'] });
  const probe = parseRenderProbeJson(raw);
  const notes: string[] = [];
  if (probe.width !== SERVER_RENDER_WIDTH || probe.height !== SERVER_RENDER_HEIGHT) {
    throw new Error(`Server render QA failed: rendered ${probe.width}x${probe.height}, expected ${SERVER_RENDER_WIDTH}x${SERVER_RENDER_HEIGHT}.`);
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
    const res = spawnSync('ffmpeg', [
      '-hide_banner', '-i', filePath, '-vn',
      '-af', `loudnorm=I=${SERVER_RENDER_TARGET_LUFS}:TP=-1:LRA=11:print_format=json`,
      '-f', 'null', '-',
    ], { timeout: 60_000, maxBuffer: 16 * 1024 * 1024 });
    const m = parseLoudnormJson(`${res.stdout?.toString() ?? ''}\n${res.stderr?.toString() ?? ''}`);
    if (m && m.inputI > -60) {
      measuredLufs = Math.round(m.inputI * 10) / 10;
      measuredTruePeakDb = Math.round(m.inputTp * 10) / 10;
    } else {
      notes.push('Rendered audio present but loudness unmeasurable (near-silence); no LUFS claimed.');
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

/** Credit overlay text from the run's own provenance (music + scene assets).
 * Attribution only — never a permission claim. Null when nothing to credit. */
export function deriveRenderCreditOverlay(run: ReelRun, workspace: CreatorWorkspace): string | null {
  const names = new Set<string>();
  const add = (v?: string | null) => { const t = v?.trim(); if (t) names.add(t); };
  add(run.musicTrack?.creatorCredit);
  for (const sc of run.scenes ?? []) {
    if (sc.visualAssetId) add(workspace.materials.find((m) => m.id === sc.visualAssetId)?.creatorCredit);
  }
  if (names.size === 0) return null;
  return `Credit: ${[...names].join('; ')}`.slice(0, 120);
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

function resolveLocalMediaFile(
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
}): string {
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

  return `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,zoompan=z='${zExpr}':x='${xExpr}':y='${yExpr}':d=${frames}:s=${SERVER_RENDER_WIDTH}x${SERVER_RENDER_HEIGHT}:fps=${FPS},format=yuv420p,setsar=1`;
}

function buildMotionCropForVideo(params: {
  preset: KenBurnsPreset;
  clipDurationSec: number;
  punchInAtSec: number | null;
}): string {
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

  return `fps=${FPS},scale=${SERVER_RENDER_WIDTH}:${SERVER_RENDER_HEIGHT}:force_original_aspect_ratio=increase,crop=${SERVER_RENDER_WIDTH}:${SERVER_RENDER_HEIGHT},setsar=1,crop=w='${wExpr}':h='${hExpr}':x='${xExpr}':y='${yExpr}',scale=${SERVER_RENDER_WIDTH}:${SERVER_RENDER_HEIGHT}:flags=bilinear,format=yuv420p,setsar=1`;
}

function escapePathForAssFilter(filePath: string): string {
  return filePath
    .replace(/\\/g, '/')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'");
}

/**
 * Renders a complete 1080x1920 H.264 MP4 reel on the server using FFmpeg:
 * - Real verified visuals per scene (refuses black screens loudly)
 * - Ken Burns zoompan/crop motion + Zoom Punch-In on key lines
 * - Scene transitions via xfade (`fade`, `slideleft`, `smoothleft`)
 * - All 18 Knowledge Book caption animations via libass (`ass=`), over a
 *   caption-band backing only (no full-frame black scrim)
 * - Voiceover + ducked music via amix, loudnorm to -14 LUFS / -1 dBTP
 * - Small-font credit overlay from run provenance when present
 * - Post-render probe QA (dims/codec/duration/audio/measured LUFS)
 */
export function renderRunToServerMp4(params: {
  workspace: CreatorWorkspace;
  run: ReelRun;
  includeMusic?: boolean;
  karaokeStyle?: KaraokeCaptionStyleId;
  captionAnimationOverride?: CaptionAnimationStyleId;
  transitionOverride?: SceneTransitionType;
  /** Explicit credit overlay; default derives from run provenance. */
  creditOverlayText?: string | null;
}): {
  mediaUrl: string;
  filename: string;
  sizeBytes: number;
  totalDurationSec: number;
  transitionsUsed: SceneTransitionType[];
  captionAnimationDefault: CaptionAnimationStyleId;
  format: 'mp4';
  width: number;
  height: number;
  creditOverlayText: string | null;
  loopBlendSec: number;
  editPlanExecution: EditPlanExecutionReport;
  qa: ServerRenderQa;
} {
  const { workspace, run } = params;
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
    const creditOverlayText =
      params.creditOverlayText !== undefined
        ? params.creditOverlayText
        : deriveRenderCreditOverlay(run, workspace);
    const assContent = buildAssSubtitleForRun({
      run,
      karaokeStyle: params.karaokeStyle,
      captionAnimationOverride: params.captionAnimationOverride ?? editPlanExecution.captionAnimation,
      brandKit,
      creditOverlayText,
      totalDurationSec,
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
        ffmpegArgs.push('-f', 'lavfi', '-t', String(clipDur), '-i', `color=c=0x0a0a0a:s=${SERVER_RENDER_WIDTH}x${SERVER_RENDER_HEIGHT}:r=${FPS}`);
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

    const filterParts: string[] = [];
    resolvedScenes.forEach((sc, i) => {
      const clipDur = clipPaddedDurations[i];
      const vFilter = sc.isTextCard
        ? `fps=${FPS},scale=${SERVER_RENDER_WIDTH}:${SERVER_RENDER_HEIGHT},format=yuv420p,setsar=1`
        : sc.isVideo
        ? buildMotionCropForVideo({
            preset: sc.kenBurnsPreset,
            clipDurationSec: clipDur,
            punchInAtSec: sc.punchInAtSec,
          })
        : buildZoompanFilterForImage({
            preset: sc.kenBurnsPreset,
            clipDurationSec: clipDur,
            punchInAtSec: sc.punchInAtSec,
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

    // Caption backing only — a translucent band behind the caption zone
    // (x 4%..86% clear of the right action rail, y 39.5%..56.5%), NOT a
    // full-frame black scrim darkening the whole picture. Alpha capped so
    // footage stays visible through it.
    const backingAlpha = Math.max(0.12, Math.min(0.30, brandKit.scrimOpacity)).toFixed(2);
    const escapedAss = escapePathForAssFilter(assPath);
    filterParts.push(
      `${currentVLabel}drawbox=x=iw*0.04:y=ih*0.395:w=iw*0.82:h=ih*0.17:color=black@${backingAlpha}:t=fill,ass='${escapedAss}'[vout]`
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
    const filename = `${run.id}-ffmpeg.mp4`.replace(/[^a-zA-Z0-9._-]/g, '');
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

    execFileSync('ffmpeg', ffmpegArgs, {
      timeout: serverRenderTimeoutMs(totalDurationSec),
      maxBuffer: 8 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    // Probe QA on the written file; throws loudly on wrong dims/codec/
    // duration or lost audio instead of handing back a broken export.
    const qa = probeServerRenderOutput(outPath, {
      totalDurationSec,
      expectAudio: Boolean(audioOutLabel),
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
      creditOverlayText,
      loopBlendSec: loopPlan.blendSec,
      qa,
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
