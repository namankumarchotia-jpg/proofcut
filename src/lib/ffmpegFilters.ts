/**
 * Pro-technique FFmpeg filter builders (pure string builders, no I/O).
 *
 * Honest capability labels:
 *  - FFmpeg CAN do: xfade transitions, expression-keyframed zoom/pan/
 *    overlay position, speed ramps (setpts + atempo), crop/reframe,
 *    blurred-background fill, simple alpha/luma masks, drawbox guides.
 *  - FFmpeg CANNOT do (not claimed anywhere here): ML subject/face
 *    tracking, content-aware fill, optical-flow retiming (minterpolate
 *    exists but is slow/artefact-prone and is NOT used), rotoscoping,
 *    true motion blur, or per-object effects. Keyframes below animate
 *    the whole frame/overlay, not a detected subject.
 * All builders validate/clamp parameters so a bad plan degrades to a
 * safe filter instead of an ffmpeg parse error at render time.
 */

const clamp = (n: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));
const f3 = (n: number): string => n.toFixed(3);
const even = (n: number): number => Math.max(2, Math.round(n) - (Math.round(n) % 2));

export type Easing = 'linear' | 'ease_in' | 'ease_out' | 'ease_in_out';

/** Easing as an ffmpeg expression over progress variable `p` (0..1). */
export function easingExpr(easing: Easing, p = 'p'): string {
  switch (easing) {
    case 'ease_in':
      return `(${p})*(${p})`;
    case 'ease_out':
      return `(1-(1-(${p}))*(1-(${p})))`;
    case 'ease_in_out':
      return `((${p})*(${p})*(3-2*(${p})))`; // smoothstep
    default:
      return `(${p})`;
  }
}

export interface Keyframe {
  tSec: number;
  value: number;
}

/**
 * Piecewise keyframed value as an ffmpeg expression over time var `t`
 * (seconds). Holds first/last value outside the keyframe range; each
 * segment eases between its endpoints. This is how scale/position/
 * opacity keyframes are expressed without a real animation engine.
 */
export function keyframeExpr(
  keyframes: Keyframe[],
  easing: Easing = 'ease_in_out',
  timeVar = 't'
): string {
  const kfs = [...keyframes]
    .filter((k) => Number.isFinite(k.tSec) && Number.isFinite(k.value))
    .sort((a, b) => a.tSec - b.tSec);
  if (kfs.length === 0) return '0';
  if (kfs.length === 1) return f3(kfs[0].value);
  let expr = f3(kfs[kfs.length - 1].value);
  for (let i = kfs.length - 2; i >= 0; i--) {
    const a = kfs[i];
    const b = kfs[i + 1];
    const span = Math.max(0.001, b.tSec - a.tSec);
    const p = `((${timeVar}-${f3(a.tSec)})/${f3(span)})`;
    const seg = `(${f3(a.value)}+(${f3(b.value - a.value)})*${easingExpr(easing, p)})`;
    expr = `if(lt(${timeVar},${f3(b.tSec)}),${seg},${expr})`;
  }
  return `if(lt(${timeVar},${f3(kfs[0].tSec)}),${f3(kfs[0].value)},${expr})`;
}

// ── Transitions (xfade) ──────────────────────────────────────────────

/** xfade transitions we expose; all exist in stock ffmpeg >= 4.3. */
export const XFADE_TRANSITIONS = [
  'fade', 'fadeblack', 'fadewhite', 'dissolve', 'pixelize',
  'slideleft', 'slideright', 'slideup', 'slidedown',
  'wipeleft', 'wiperight', 'wipeup', 'wipedown',
  'circleopen', 'circleclose', 'smoothleft', 'smoothright',
] as const;
export type XfadeTransition = (typeof XFADE_TRANSITIONS)[number];

export interface XfadeStep {
  filter: string;
  /** Offset (s) at which this transition starts in the output timeline. */
  offsetSec: number;
  durationSec: number;
}

/**
 * One xfade step. Duration is clamped to at most half the shorter clip
 * (xfade fails/garbles when the transition eats a whole clip).
 */
export function buildXfadeStep(input: {
  transition: string;
  /** Duration of the accumulated output before this clip. */
  accumulatedSec: number;
  nextClipSec: number;
  durationSec?: number;
}): XfadeStep {
  const transition = (XFADE_TRANSITIONS as readonly string[]).includes(input.transition)
    ? input.transition
    : 'fade';
  const durationSec = clamp(
    input.durationSec ?? 0.4,
    0.05,
    Math.max(0.05, Math.min(input.accumulatedSec, input.nextClipSec) / 2)
  );
  const offsetSec = Math.max(0, input.accumulatedSec - durationSec);
  return {
    filter: `xfade=transition=${transition}:duration=${f3(durationSec)}:offset=${f3(offsetSec)}`,
    offsetSec: Math.round(offsetSec * 1000) / 1000,
    durationSec: Math.round(durationSec * 1000) / 1000,
  };
}

/** Total output duration of clips joined by xfade overlaps. */
export function xfadeTotalDuration(clipSecs: number[], transitionSecs: number[]): number {
  const clips = clipSecs.reduce((a, b) => a + Math.max(0, b), 0);
  const overlaps = transitionSecs.reduce((a, b) => a + Math.max(0, b), 0);
  return Math.round(Math.max(0, clips - overlaps) * 1000) / 1000;
}

// ── Keyframed scale / position / opacity ─────────────────────────────

/**
 * Keyframed zoom (Ken Burns generalised) over a STILL: zoompan with an
 * eased keyframe expression over frame time (`on`/fps). zoompan emits
 * `d` frames per INPUT frame, so the builder selects only the first
 * input frame — feeding it a video without that select multiplies the
 * frame count (verified on synthetic media). For moving footage use a
 * crop-expression pan instead; this builder is for stills/graphics.
 * Output size is forced even for H.264.
 */
export function buildKeyframedZoom(input: {
  keyframes: Keyframe[]; // value = zoom factor, 1 = full frame
  fps?: number;
  outWidth?: number;
  outHeight?: number;
  focalXNorm?: number;
  focalYNorm?: number;
  easing?: Easing;
  durationSec: number;
}): string {
  const fps = clamp(input.fps ?? 25, 1, 60);
  const w = even(input.outWidth ?? 1080);
  const h = even(input.outHeight ?? 1920);
  const frames = Math.max(1, Math.round(clamp(input.durationSec, 0.1, 120) * fps));
  const zoom = keyframeExpr(
    input.keyframes.map((k) => ({ tSec: k.tSec, value: clamp(k.value, 1, 3) })),
    input.easing ?? 'ease_in_out',
    `(on/${fps})`
  );
  const fx = clamp(input.focalXNorm ?? 0.5, 0, 1);
  const fy = clamp(input.focalYNorm ?? 0.5, 0, 1);
  return (
    `select='eq(n,0)',zoompan=z='${zoom}':x='(iw-iw/zoom)*${f3(fx)}':y='(ih-ih/zoom)*${f3(fy)}'` +
    `:d=${frames}:s=${w}x${h}:fps=${fps},format=yuv420p,setsar=1`
  );
}

/**
 * Keyframed overlay position (e.g. picture-in-picture / graphic layer):
 * x/y expressions over `t`, clamped by the caller to the safe zone via
 * min/max in the expression itself so a keyframe can never push the
 * overlay under the platform action rail / caption tray.
 */
export function buildKeyframedOverlay(input: {
  xKeyframes: Keyframe[]; // px in output space
  yKeyframes: Keyframe[];
  easing?: Easing;
  outWidth?: number;
  outHeight?: number;
  overlayWidth: number;
  overlayHeight: number;
  /** Right action-rail + bottom tray reserves (px at output size). */
  safeRightPx?: number;
  safeBottomPx?: number;
}): string {
  const w = input.outWidth ?? 1080;
  const h = input.outHeight ?? 1920;
  const maxX = Math.max(0, w - input.overlayWidth - (input.safeRightPx ?? 150));
  const maxY = Math.max(0, h - input.overlayHeight - (input.safeBottomPx ?? 330));
  const x = keyframeExpr(input.xKeyframes, input.easing, 't');
  const y = keyframeExpr(input.yKeyframes, input.easing, 't');
  return `overlay=x='min(max(${x},0),${maxX})':y='min(max(${y},0),${maxY})':eval=frame`;
}

/**
 * Opacity ramps. Honest limit: ffmpeg has no arbitrary alpha keyframe
 * curve on a plain stream; fade in/out (with curve) + constant alpha
 * via colorchannelmixer is what exists. Alpha needs yuva420p.
 */
export function buildOpacityFilter(input: {
  fadeInSec?: number;
  fadeOutStartSec?: number;
  fadeOutSec?: number;
  constantAlpha?: number; // 0..1
}): string {
  const parts = ['format=yuva420p'];
  if (input.constantAlpha != null) {
    parts.push(`colorchannelmixer=aa=${f3(clamp(input.constantAlpha, 0, 1))}`);
  }
  if ((input.fadeInSec ?? 0) > 0) {
    parts.push(`fade=t=in:st=0:d=${f3(clamp(input.fadeInSec as number, 0.05, 5))}:alpha=1`);
  }
  if ((input.fadeOutSec ?? 0) > 0 && input.fadeOutStartSec != null) {
    parts.push(
      `fade=t=out:st=${f3(Math.max(0, input.fadeOutStartSec))}:d=${f3(clamp(input.fadeOutSec as number, 0.05, 5))}:alpha=1`
    );
  }
  return parts.join(',');
}

// ── Speed ramps ──────────────────────────────────────────────────────

export interface SpeedSegment {
  startSec: number;
  endSec: number;
  /** Playback speed; 2 = twice as fast, 0.5 = half speed. */
  speed: number;
}

/** atempo only accepts 0.5..100 in modern ffmpeg but quality falls off
 * a cliff outside 0.5..2 per stage, so decompose into chained stages. */
export function atempoChain(speed: number): string {
  let remaining = clamp(speed, 0.25, 4);
  const stages: string[] = [];
  while (remaining > 2) {
    stages.push('atempo=2.000');
    remaining /= 2;
  }
  while (remaining < 0.5) {
    stages.push('atempo=0.500');
    remaining /= 0.5;
  }
  stages.push(`atempo=${f3(remaining)}`);
  return stages.join(',');
}

export interface SpeedRampPlan {
  /** filter_complex fragments; input label [0:v]/[0:a], outputs [vramp]/[aramp]. */
  filterComplex: string;
  outputDurationSec: number;
  segmentCount: number;
}

/**
 * Speed ramp over segments of one input: trim + setpts per segment,
 * atempo chain for audio (pitch-preserved by atempo's WSOLA; extreme
 * speeds will artefacts — labelled, not hidden), concat. Segments are
 * sorted, overlaps/gaps are the caller's editorial choice.
 */
export function buildSpeedRamp(input: {
  segments: SpeedSegment[];
  hasAudio: boolean;
  fps?: number;
}): SpeedRampPlan {
  const segs = input.segments
    .filter((s) => s.endSec > s.startSec)
    .sort((a, b) => a.startSec - b.startSec)
    .map((s) => ({ ...s, speed: clamp(s.speed, 0.25, 4) }));
  if (segs.length === 0) throw new Error('Speed ramp needs at least one segment.');
  const fps = clamp(input.fps ?? 25, 1, 60);
  const parts: string[] = [];
  const vLabels: string[] = [];
  const aLabels: string[] = [];
  let outDur = 0;
  segs.forEach((s, i) => {
    outDur += (s.endSec - s.startSec) / s.speed;
    parts.push(
      `[0:v]trim=start=${f3(s.startSec)}:end=${f3(s.endSec)},setpts=(PTS-STARTPTS)/${f3(s.speed)},fps=${fps}[v${i}]`
    );
    vLabels.push(`[v${i}]`);
    if (input.hasAudio) {
      parts.push(
        `[0:a]atrim=start=${f3(s.startSec)}:end=${f3(s.endSec)},asetpts=PTS-STARTPTS,${atempoChain(s.speed)}[a${i}]`
      );
      aLabels.push(`[a${i}]`);
    }
  });
  parts.push(`${vLabels.join('')}concat=n=${segs.length}:v=1:a=0[vramp]`);
  if (input.hasAudio) {
    parts.push(`${aLabels.join('')}concat=n=${segs.length}:v=0:a=1[aramp]`);
  }
  return {
    filterComplex: parts.join(';'),
    outputDurationSec: Math.round(outDur * 1000) / 1000,
    segmentCount: segs.length,
  };
}

// ── Crop / reframe / blur-fill / mask / safe-zone guides ─────────────

/** Focal crop to target aspect + scale, even dims, lanczos. */
export function buildFocalCropScale(input: {
  srcWidth: number;
  srcHeight: number;
  focalXNorm?: number;
  focalYNorm?: number;
  outWidth?: number;
  outHeight?: number;
}): string {
  const outW = even(input.outWidth ?? 1080);
  const outH = even(input.outHeight ?? 1920);
  const aspect = outW / outH;
  const srcW = Math.max(16, input.srcWidth);
  const srcH = Math.max(16, input.srcHeight);
  let cropW: number;
  let cropH: number;
  if (srcW / srcH > aspect) {
    cropH = srcH;
    cropW = Math.round(cropH * aspect);
  } else {
    cropW = srcW;
    cropH = Math.round(cropW / aspect);
  }
  cropW = even(Math.min(cropW, srcW));
  cropH = even(Math.min(cropH, srcH));
  const x = Math.round(clamp((input.focalXNorm ?? 0.5) * srcW - cropW / 2, 0, srcW - cropW));
  const y = Math.round(clamp((input.focalYNorm ?? 0.5) * srcH - cropH / 2, 0, srcH - cropH));
  return `crop=${cropW}:${cropH}:${x}:${y},scale=${outW}:${outH}:flags=lanczos,setsar=1`;
}

/**
 * Blurred-background fill (the standard pro reframe when cropping would
 * cut the subject): blurred full-frame background + sharp foreground
 * fitted inside, centred. filter_complex; input [0:v], output [vfill].
 */
export function buildBlurFillReframe(input: {
  outWidth?: number;
  outHeight?: number;
  blurSigma?: number;
  darken?: number; // 0..1 brightness reduction on background
}): string {
  const w = even(input.outWidth ?? 1080);
  const h = even(input.outHeight ?? 1920);
  const sigma = clamp(input.blurSigma ?? 40, 1, 100);
  const darken = clamp(input.darken ?? 0.15, 0, 0.8);
  return [
    `[0:v]split=2[bg][fg]`,
    `[bg]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},gblur=sigma=${sigma},eq=brightness=-${f3(darken)}[bgblur]`,
    `[fg]scale=${w}:${h}:force_original_aspect_ratio=decrease[fgfit]`,
    `[bgblur][fgfit]overlay=(W-w)/2:(H-h)/2,format=yuv420p,setsar=1[vfill]`,
  ].join(';');
}

/**
 * Simple mask basics. Honest limits: lumakey keys on brightness (works
 * for white/black-background graphics, NOT people); alphamerge needs a
 * real alpha/matte input. Neither is rotoscoping or ML matting.
 */
export function buildLumaKeyMask(input: {
  threshold?: number; // 0..1
  tolerance?: number;
  softness?: number;
}): string {
  const t = clamp(input.threshold ?? 0.9, 0, 1);
  const tol = clamp(input.tolerance ?? 0.1, 0, 1);
  const soft = clamp(input.softness ?? 0.05, 0, 1);
  return `format=yuva420p,lumakey=threshold=${f3(t)}:tolerance=${f3(tol)}:softness=${f3(soft)}`;
}

/**
 * Safe-zone guide overlay for PREVIEW/QA renders only (never a final
 * export): draws the caption-tray and action-rail occlusion boxes so a
 * human can see what the platform UI will cover.
 */
export function buildSafeZoneGuides(input: {
  outWidth?: number;
  outHeight?: number;
  trayHeightPx?: number;
  railWidthPx?: number;
  topBarPx?: number;
}): string {
  const w = input.outWidth ?? 1080;
  const h = input.outHeight ?? 1920;
  const tray = input.trayHeightPx ?? 330;
  const rail = input.railWidthPx ?? 150;
  const top = input.topBarPx ?? 180;
  const box = (x: number, y: number, bw: number, bh: number, color: string) =>
    `drawbox=x=${x}:y=${y}:w=${bw}:h=${bh}:color=${color}@0.35:t=fill`;
  return [
    box(0, h - tray, w, tray, 'red'),
    box(w - rail, Math.round(h * 0.45), rail, Math.round(h * 0.4), 'orange'),
    box(0, 0, w, top, 'yellow'),
  ].join(',');
}
