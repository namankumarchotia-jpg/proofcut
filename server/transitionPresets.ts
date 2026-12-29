/**
 * Renderer transition / accent presets (integration batch 2, Lane B).
 *
 * Paraphrased from technique-backlog entries (each n=1 creator
 * demonstration unless noted): inkblot luma-matte match cut, low-shutter
 * blur transition, flash-cut montage, pop-in collage + object pop-in
 * zoom, inverted/glow/distortion accent frames, subject flash-exposure
 * pop (`flash_pop`), and speed-ramp quality rules. No engagement metric
 * is claimed for any preset; selection is by niche fit + guardrails.
 *
 * This is a library only — serverRender.ts does not call it yet (the
 * coordinator wires it). Contract for every builder:
 *  - Inputs are filter-graph labels (with or without brackets) of
 *    streams ALREADY normalised to the same width/height/fps,
 *    format=yuv420p, setsar=1 — exactly the [v{i}] labels serverRender
 *    builds per scene before its xfade chain.
 *  - Output is a filter_complex fragment plus the output label; splice
 *    the fragment into filterParts and continue from outputLabel.
 *  - Builders are pure string builders. The one render helper uses
 *    execFile with an argument array, never a shell string.
 *  - Flashing presets enforce photosensitivity guards (flash density /
 *    minimum interval) by clamping and warning, never silently.
 *  - Auto-publish stays OFF and human approval gates any render using
 *    these; nothing here publishes or weakens a quality gate.
 * Batch 83 owner fix (batch82 hunt #1): renderPresetGraph only
 * renders an allowlisted builder-vocabulary graph (no movie=/lavfi
 * file source, no URL/dash inputs, bounded inputs/graph/timeout);
 * labels/accents/flash times are bounded, accent kinds are an
 * own-enum check (toString/constructor refuse, never crash), and
 * corrupt values are never echoed in errors/warnings. Disclosed
 * bounds: label <=32 chars, accents <=64, flash times <=256,
 * reel/offset/duration <=600s, render inputs <=32, graph
 * <=20000 chars, render timeout <=300000ms.
 */
import { execFile } from 'child_process';
import { promisify } from 'util';
import { isScreenedText } from './ffmpegAnalysis';
import { isSafeLocalStagedPath } from './ffprobeVerify';

const execFileAsync = promisify(execFile);

export interface BuiltPreset {
  presetId: string;
  filterComplex: string;
  outputLabel: string;
  warnings: string[];
}

export interface TransitionPresetMeta {
  id: string;
  name: string;
  nicheFit: string[];
  guardrails: string[];
}

export const TRANSITION_MAX_LABEL_CHARS = 32;
export const TRANSITION_MAX_ACCENTS = 64;
export const TRANSITION_MAX_FLASH_TIMES = 256;
export const TRANSITION_MAX_REEL_SEC = 600;
export const TRANSITION_MAX_RENDER_INPUTS = 32;
export const TRANSITION_MAX_GRAPH_CHARS = 20_000;
export const TRANSITION_MAX_RENDER_TIMEOUT_MS = 300_000;

const fmt = (n: number) => {
  // Last line of defence: a non-finite number must never be spliced
  // into a filter graph (batch 38, BATCH37_OWNER_FIXES #6). The
  // corrupt value itself is never echoed (batch 83).
  if (typeof n !== 'number' || !Number.isFinite(n)) {
    throw new Error('non-finite value refused in filter graph (withheld)');
  }
  return (Math.round(n * 1000) / 1000).toString();
};

function label(raw: string): string {
  // Batch 83: bounded label, generic error — a 100k or
  // guarantee/phone label is never spliced or echoed.
  if (typeof raw !== 'string' || raw.length > TRANSITION_MAX_LABEL_CHARS + 2) {
    throw new Error('invalid filter-graph label (withheld); preset refused');
  }
  const clean = raw.replace(/^\[|\]$/g, '');
  if (clean.length > TRANSITION_MAX_LABEL_CHARS
    || !/^[A-Za-z0-9_]+$/.test(clean) || isScreenedText(clean)) {
    throw new Error('invalid filter-graph label (withheld); preset refused');
  }
  return clean;
}

/** Getter-safe snapshot of only the known keys a builder reads. */
function pick<T extends object>(params: T, keys: string[]): T {
  try {
    if (!params || typeof params !== 'object' || Array.isArray(params)) {
      throw new Error('preset params are corrupt (withheld); preset refused');
    }
    const out: Record<string, unknown> = {};
    for (const key of keys) out[key] = (params as Record<string, unknown>)[key];
    return out as T;
  } catch (err) {
    if (err instanceof Error && err.message.includes('preset params are corrupt')) throw err;
    throw new Error('preset params are corrupt (withheld); preset refused');
  }
}
function snapArray(raw: unknown): unknown[] | null {
  try { return Array.isArray(raw) ? raw.slice() : null; } catch { return null; }
}

const clamp = (n: number, lo: number, hi: number) => {
  if (![n, lo, hi].every((v) => typeof v === 'number' && Number.isFinite(v))) {
    throw new Error('non-finite clamp refused (withheld)');
  }
  return Math.min(hi, Math.max(lo, n));
};

/* Batch 38 source validation: every numeric/dimension that reaches
 * the filter graph is finite and in range, or the builder throws
 * (callers already fall back to a plain xfade / no accent). Finite
 * out-of-recipe values keep the existing clamp+warning behaviour;
 * corrupt values (NaN/Infinity/strings/zero fps) are never clamped
 * into a graph, and string dimensions can no longer splice raw
 * filter text (width "1080,evil" -> scale=1080,evil). */
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function reqNum(name: string, v: unknown, min: number, max = TRANSITION_MAX_REEL_SEC): number {
  if (!fin(v) || v < min || v > max) {
    throw new Error(`${name} is corrupt (need finite ${min}..${max}, value withheld); preset refused`);
  }
  return v;
}
function reqDim(name: string, v: unknown): number {
  if (!fin(v) || !Number.isInteger(v) || v < 16 || v > 7680) {
    throw new Error(`${name} is corrupt (need integer pixels 16..7680, value withheld); preset refused`);
  }
  return v;
}
function reqFps(v: unknown): number {
  return v === undefined ? 25 : reqNum('fps', v, 1, 120);
}
function reqLabels(raw: unknown, min: number, max: number, what: string): string[] {
  const arr = snapArray(raw);
  if (!arr || arr.length < min || arr.length > max) {
    throw new Error(`${what} needs ${min}..${max} input labels; preset refused`);
  }
  return arr.map((v) => label(v as string));
}

/** Photosensitivity guard constants (general flash threshold ≈3/sec). */
export const MAX_FLASHES_PER_SEC = 3;
export const MIN_FLASH_INTERVAL_SEC = 0.34;

export interface FlashDensityVerdict {
  ok: boolean;
  flashes: number;
  maxInAnySecond: number;
  violations: string[];
}

/** Pure check used by flash presets and QA: no 1s window may hold >3 flashes. */
export function guardFlashDensity(flashStartTimesSec: number[]): FlashDensityVerdict {
  // Batch 38: photosensitivity guard must not be blind to corrupt
  // times — [NaN x5] previously returned ok:true, maxInAnySecond 0.
  // Batch 83: bounded count/violations and corrupt values are
  // counted, never echoed (guarantee/phone text stayed out).
  const arr = snapArray(flashStartTimesSec);
  if (!arr) {
    return { ok: false, flashes: 0, maxInAnySecond: 0, violations: ['flash times are not an array — density unmeasured, blocked'] };
  }
  if (arr.length > TRANSITION_MAX_FLASH_TIMES) {
    return {
      ok: false, flashes: arr.length, maxInAnySecond: 0,
      violations: [`flash time count ${arr.length} exceeds the ${TRANSITION_MAX_FLASH_TIMES} bound — density unmeasured, blocked`],
    };
  }
  const corrupt = arr.filter((t) => !fin(t) || (t as number) < 0 || (t as number) > TRANSITION_MAX_REEL_SEC);
  if (corrupt.length) {
    return {
      ok: false,
      flashes: arr.length,
      maxInAnySecond: 0,
      violations: [`${corrupt.length} flash time(s) are corrupt (withheld) — density unmeasured, blocked`],
    };
  }
  const times = (arr as number[]).sort((a, b) => a - b);
  const violations: string[] = [];
  let intervalViolations = 0;
  let maxInAnySecond = 0;
  for (let i = 0; i < times.length; i++) {
    const inWindow = times.filter((t) => t >= times[i] && t < times[i] + 1).length;
    maxInAnySecond = Math.max(maxInAnySecond, inWindow);
    if (i > 0 && times[i] - times[i - 1] < MIN_FLASH_INTERVAL_SEC) {
      intervalViolations += 1;
      if (violations.length < 20) {
        violations.push(
          `flashes at ${fmt(times[i - 1])}s and ${fmt(times[i])}s are closer than ${MIN_FLASH_INTERVAL_SEC}s`,
        );
      }
    }
  }
  if (intervalViolations > violations.length) {
    violations.push(`+${intervalViolations - violations.length} more flash-interval violation(s) (summarised)`);
  }
  if (maxInAnySecond > MAX_FLASHES_PER_SEC) {
    violations.push(`${maxInAnySecond} flashes inside one second (max ${MAX_FLASHES_PER_SEC})`);
  }
  return { ok: violations.length === 0, flashes: times.length, maxInAnySecond, violations };
}

// ── Inkblot match cut ────────────────────────────────────────────────
/**
 * Luma-matte inkblot wipe between two subject-locked scenes (same
 * object/product, matched framing, different background). Implemented
 * as an xfade custom expression: a radial threshold with angular noise
 * lobes expands with progress P, so scene B "melts" in around the
 * subject instead of a straight wipe edge.
 *
 * Honest limits: (1) there is no subject segmentation here — if the two
 * framings are not matched, the subject will appear to morph; the
 * brain should only select this for matched pairs and fall back to
 * whip/mask otherwise. (2) xfade custom expressions evaluate per pixel
 * and are slow (measured ~13s for a 2s 360x640 synthetic on this VM);
 * keep duration short and consider a proxy render. (3) If the bundled
 * ffmpeg lacks xfade custom (very old builds), fall back to
 * transition=circleopen — documented, not silently substituted.
 */
export function inkblotMatchCut(params: {
  inputLabels: [string, string];
  offsetSec: number;
  durationSec?: number;
  outputLabel?: string;
  /** Inkblot centre as frame fractions. Default frame centre. */
  centre?: { x: number; y: number };
}): BuiltPreset {
  params = pick(params, ['inputLabels', 'offsetSec', 'durationSec', 'outputLabel', 'centre']);
  const [a, b] = reqLabels(params?.inputLabels, 2, 2, 'inkblot_match_cut');
  const out = label(params.outputLabel ?? 'vinkblot');
  const warnings: string[] = [];
  reqNum('offsetSec', params.offsetSec, 0);
  if (params.durationSec !== undefined) reqNum('durationSec', params.durationSec, 0.001, 60);
  if (params.centre !== undefined) {
    params.centre = pick(params.centre as Record<string, unknown>, ['x', 'y']) as { x: number; y: number };
    reqNum('centre.x', params.centre?.x, -1, 2);
    reqNum('centre.y', params.centre?.y, -1, 2);
  }
  const requested = params.durationSec ?? 0.7;
  const duration = clamp(requested, 0.3, 1.2);
  if (duration !== requested) warnings.push(`inkblot duration clamped to ${fmt(duration)}s (0.3–1.2s)`);
  const cx = clamp(params.centre?.x ?? 0.5, 0.1, 0.9);
  const cy = clamp(params.centre?.y ?? 0.5, 0.1, 0.9);
  // Radial distance (aspect-corrected by W/H via normalised coords) plus
  // two angular sine lobes = irregular ink edge; soft 0.12-wide blend band.
  // NOTE: ffmpeg's xfade custom P counts DOWN 1→0 across the transition
  // (verified on synthetic renders 12 Dec 2026: with P*1.55 the inkblot
  // shrank and revealed scene A again), hence (1-P).
  const expr =
    `A+(B-A)*clip(((1-P)*1.55-(sqrt(pow((X-W*${fmt(cx)})/(W/2),2)+pow((Y-H*${fmt(cy)})/(H/2),2))` +
    `+0.13*sin(atan2(Y-H*${fmt(cy)},X-W*${fmt(cx)})*5)` +
    `+0.07*sin(atan2(Y-H*${fmt(cy)},X-W*${fmt(cx)})*9+1.7)))/0.12,0,1)`;
  return {
    presetId: 'inkblot_match_cut',
    filterComplex:
      `[${a}][${b}]xfade=transition=custom:duration=${fmt(duration)}` +
      `:offset=${fmt(Math.max(0, params.offsetSec))}:expr='${expr}'[${out}]`,
    outputLabel: out,
    warnings,
  };
}

// ── Slow-shutter swipe ───────────────────────────────────────────────
/**
 * Synthesised low-shutter transition: directional-feeling blur over
 * 3–6 frames at the cut plus a slight arc pan (crop window sweeps on a
 * sine while punched in 6%), joined with a smooth slide. No ND-filter
 * footage needed. Blur is windowed with timeline enable so the rest of
 * each clip stays sharp.
 */
export function slowShutterSwipe(params: {
  inputLabels: [string, string];
  offsetSec: number;
  width: number;
  height: number;
  fps?: number;
  /** Blur window in frames, clamped 3–6. Default 5. */
  blurFrames?: number;
  /**
   * Batch 4: xfade duration, decoupled from the blur window. The render
   * pads each clip by the transition overlap (whip_pan 0.28s); the xfade
   * MUST equal that padded overlap or every later caption drifts. The
   * 3–6 frame blur sits inside the overlap (A tail + B head), so timing
   * geometry is exact. Defaults to the blur window (standalone use).
   */
  durationSec?: number;
  direction?: 'left' | 'right';
  outputLabel?: string;
}): BuiltPreset {
  params = pick(params, ['inputLabels', 'offsetSec', 'width', 'height', 'fps', 'blurFrames', 'durationSec', 'direction', 'outputLabel']);
  const [a, b] = reqLabels(params?.inputLabels, 2, 2, 'slow_shutter_swipe');
  const out = label(params.outputLabel ?? 'vswipe');
  reqNum('offsetSec', params.offsetSec, 0);
  reqDim('width', params.width);
  reqDim('height', params.height);
  if (params.blurFrames !== undefined) reqNum('blurFrames', params.blurFrames, 0.001, 240);
  if (params.durationSec !== undefined) reqNum('durationSec', params.durationSec, 0.001, 60);
  if (params.direction !== undefined && params.direction !== 'left' && params.direction !== 'right') {
    throw new Error('direction is corrupt (withheld); preset refused');
  }
  const fps = reqFps(params.fps);
  const warnings: string[] = [];
  const requestedFrames = params.blurFrames ?? 5;
  const frames = Math.round(clamp(requestedFrames, 3, 6));
  if (frames !== requestedFrames) warnings.push(`slow-shutter blur clamped to ${frames} frames (3–6)`);
  const blurDur = frames / fps;
  const dur = Math.max(blurDur, params.durationSec ?? blurDur);
  if (params.durationSec !== undefined && params.durationSec < blurDur) {
    warnings.push(`slow-shutter xfade raised to blur window ${fmt(blurDur)}s`);
  }
  const offset = Math.max(0, params.offsetSec);
  const dir = params.direction === 'right' ? -1 : 1;
  // Arc spans the full overlap; blur only the 3–6 frame window at the cut:
  // A blurs as the slide starts (its stream time ≈ output time, padded
  // tail), B blurs on its head (stream time 0 when xfade consumes it).
  const arc = (start: number) =>
    `crop=w=iw*0.94:h=ih*0.94:` +
    `x='(iw-ow)/2+${dir}*iw*0.02*sin(clip((t-${fmt(start)})/${fmt(dur)},0,1)*PI)':` +
    // crop x/y expressions evaluate per frame (t is available); crop has
    // no eval option. w/h are fixed here, which crop requires.
    `y='(ih-oh)/2-ih*0.012*sin(clip((t-${fmt(start)})/${fmt(dur)},0,1)*PI)',` +
    `scale=${params.width}:${params.height}`;
  const blur = (from: number, to: number) =>
    `boxblur=lr=14:lp=2:cr=7:cp=2:enable='between(t,${fmt(from)},${fmt(to)})'`;
  const slide = params.direction === 'right' ? 'smoothright' : 'smoothleft';
  return {
    presetId: 'slow_shutter_swipe',
    filterComplex: [
      `[${a}]${arc(offset)},${blur(offset, offset + blurDur)},format=yuv420p,setsar=1[${a}sw]`,
      `[${b}]${arc(0)},${blur(0, blurDur)},format=yuv420p,setsar=1[${b}sw]`,
      `[${a}sw][${b}sw]xfade=transition=${slide}:duration=${fmt(dur)}:offset=${fmt(offset)}[${out}]`,
    ].join(';'),
    outputLabel: out,
    warnings,
  };
}

// ── Flash-cut montage ────────────────────────────────────────────────
/**
 * 4–8 short clips (0.3–0.7s) joined by 1–2 frame white flashes, with
 * exactly one B/W-inverted clip and exactly one motion-blurred clip
 * rationed into the sequence so the texture keeps changing.
 * Flash-density guard: clip lengths are extended (never shortened
 * below the guard) so flash starts stay ≥0.34s apart and ≤3/sec.
 */
export function flashCutMontage(params: {
  inputLabels: string[];
  clipDurationsSec: number[];
  width: number;
  height: number;
  fps?: number;
  flashFrames?: 1 | 2;
  invertIndex?: number;
  blurIndex?: number;
  outputLabel?: string;
}): BuiltPreset & { totalDurationSec: number; flashStartTimesSec: number[] } {
  params = pick(params, ['inputLabels', 'clipDurationsSec', 'width', 'height', 'fps', 'flashFrames', 'invertIndex', 'blurIndex', 'outputLabel']);
  const inputs = reqLabels(params?.inputLabels, 3, 32, 'flash_cut_montage');
  const out = label(params.outputLabel ?? 'vflashmontage');
  reqDim('width', params.width);
  reqDim('height', params.height);
  params.clipDurationsSec = snapArray(params.clipDurationsSec) as number[];
  if (!Array.isArray(params.clipDurationsSec)
    || params.clipDurationsSec.length !== inputs.length) {
    throw new Error('flash_cut_montage clipDurationsSec must match the clip count; preset refused');
  }
  params.clipDurationsSec.forEach((d, i) => reqNum(`clipDurationsSec[${i}]`, d, 0.001, 60));
  if (params.flashFrames !== undefined && params.flashFrames !== 1 && params.flashFrames !== 2) {
    throw new Error('flashFrames is corrupt (1 or 2, value withheld); preset refused');
  }
  if (params.invertIndex !== undefined) reqNum('invertIndex', params.invertIndex, -1000, 1000);
  if (params.blurIndex !== undefined) reqNum('blurIndex', params.blurIndex, -1000, 1000);
  const fps = reqFps(params.fps);
  const warnings: string[] = [];
  if (inputs.length > 8) warnings.push(`flash montage has ${inputs.length} clips (backlog recipe: 4–8); density guard still applies`);
  const flashFrames = params.flashFrames === 2 ? 2 : 1;
  const flashDur = flashFrames / fps;

  const invertIndex = clamp(Math.round(params.invertIndex ?? Math.floor(inputs.length / 2)), 0, inputs.length - 1);
  let blurIndex = clamp(Math.round(params.blurIndex ?? inputs.length - 1), 0, inputs.length - 1);
  if (blurIndex === invertIndex) {
    blurIndex = invertIndex === inputs.length - 1 ? invertIndex - 1 : invertIndex + 1;
    warnings.push('blur clip moved so invert and blur rationing stay on different clips');
  }

  // Guard: flash starts are separated by clip+flash; enforce the minimum
  // interval by extending short clips (trimming less), with a warning.
  const minClip = MIN_FLASH_INTERVAL_SEC - flashDur;
  const durations = inputs.map((_, i) => {
    const requested = params.clipDurationsSec[i];
    const clamped = clamp(requested, 0.3, 0.7);
    if (clamped !== requested) warnings.push(`clip ${i + 1} duration clamped to ${fmt(clamped)}s (0.3–0.7s recipe)`);
    if (clamped < minClip) {
      warnings.push(`clip ${i + 1} extended to ${fmt(minClip)}s by the flash-density guard`);
      return minClip;
    }
    return clamped;
  });

  const parts: string[] = [];
  const concatLabels: string[] = [];
  const flashStartTimesSec: number[] = [];
  let cursor = 0;
  inputs.forEach((input, i) => {
    const effect =
      i === invertIndex ? ',negate,hue=s=0' : i === blurIndex ? ',tmix=frames=4,gblur=sigma=8' : '';
    parts.push(
      `[${input}]trim=start=0:end=${fmt(durations[i])},setpts=PTS-STARTPTS${effect},` +
        `fps=${fps},format=yuv420p,setsar=1[fc${i}]`,
    );
    concatLabels.push(`[fc${i}]`);
    cursor += durations[i];
    if (i < inputs.length - 1) {
      flashStartTimesSec.push(Math.round(cursor * 1000) / 1000);
      parts.push(
        `color=c=white:s=${params.width}x${params.height}:r=${fps}:d=${fmt(flashDur)},` +
          `format=yuv420p,setsar=1[ff${i}]`,
      );
      concatLabels.push(`[ff${i}]`);
      cursor += flashDur;
    }
  });
  parts.push(`${concatLabels.join('')}concat=n=${concatLabels.length}:v=1:a=0[${out}]`);

  const density = guardFlashDensity(flashStartTimesSec);
  if (!density.ok) {
    // Should be unreachable after clamping; fail loudly rather than ship
    // a flashing sequence that breaks the guard.
    throw new Error(`flash_cut_montage flash-density guard failed: ${density.violations.join('; ')}`);
  }
  return {
    presetId: 'flash_cut_montage',
    filterComplex: parts.join(';'),
    outputLabel: out,
    warnings,
    totalDurationSec: Math.round(cursor * 1000) / 1000,
    flashStartTimesSec,
  };
}

// ── Pop-in collage ───────────────────────────────────────────────────
/**
 * 2–4 panels pop into frame in sequence (staggered slide-in + a white
 * flash on the first frame). One input = the same clip duplicated into
 * cropped panels (vlog collage); multiple inputs = one clip per panel.
 */
export function popInCollage(params: {
  inputLabels: string[];
  width: number;
  height: number;
  durationSec: number;
  fps?: number;
  staggerSec?: number;
  outputLabel?: string;
}): BuiltPreset {
  params = pick(params, ['inputLabels', 'width', 'height', 'durationSec', 'fps', 'staggerSec', 'outputLabel']);
  const inputs = reqLabels(params?.inputLabels, 1, 32, 'pop_in_collage');
  const out = label(params.outputLabel ?? 'vcollage');
  reqDim('width', params.width);
  reqDim('height', params.height);
  reqNum('durationSec', params.durationSec, 0.001);
  if (params.staggerSec !== undefined) reqNum('staggerSec', params.staggerSec, 0.001, 60);
  const fps = reqFps(params.fps);
  const warnings: string[] = [];
  const panels = clamp(inputs.length === 1 ? 4 : inputs.length, 2, 4);
  if (inputs.length > 4) warnings.push(`pop-in collage capped at 4 panels (${inputs.length} inputs given)`);
  const stagger = clamp(params.staggerSec ?? 0.12, 0.04, 0.4);
  const { width: W, height: H } = params;

  const cells =
    panels === 2
      ? [
          { x: 0, y: 0, w: W, h: Math.floor(H / 2) },
          { x: 0, y: Math.floor(H / 2), w: W, h: H - Math.floor(H / 2) },
        ]
      : panels === 3
        ? [
            { x: 0, y: 0, w: W, h: Math.floor(H / 2) },
            { x: 0, y: Math.floor(H / 2), w: Math.floor(W / 2), h: H - Math.floor(H / 2) },
            { x: Math.floor(W / 2), y: Math.floor(H / 2), w: W - Math.floor(W / 2), h: H - Math.floor(H / 2) },
          ]
        : [
            { x: 0, y: 0, w: Math.floor(W / 2), h: Math.floor(H / 2) },
            { x: Math.floor(W / 2), y: 0, w: W - Math.floor(W / 2), h: Math.floor(H / 2) },
            { x: 0, y: Math.floor(H / 2), w: Math.floor(W / 2), h: H - Math.floor(H / 2) },
            { x: Math.floor(W / 2), y: Math.floor(H / 2), w: W - Math.floor(W / 2), h: H - Math.floor(H / 2) },
          ];

  const parts: string[] = [];
  let panelSources: string[];
  if (inputs.length === 1) {
    parts.push(`[${inputs[0]}]split=${panels}${cells.map((_, i) => `[pcsrc${i}]`).join('')}`);
    panelSources = cells.map((_, i) => `pcsrc${i}`);
  } else {
    panelSources = inputs.slice(0, panels);
  }
  cells.forEach((cell, i) => {
    parts.push(
      `[${panelSources[i]}]scale=${cell.w}:${cell.h}:force_original_aspect_ratio=increase,` +
        `crop=${cell.w}:${cell.h},setsar=1,format=yuv420p[pc${i}]`,
    );
  });
  parts.push(
    `color=c=black:s=${W}x${H}:r=${fps}:d=${fmt(params.durationSec)},format=yuv420p,setsar=1[pcbase]`,
  );
  let current = 'pcbase';
  cells.forEach((cell, i) => {
    const start = i * stagger;
    const fromLeft = i % 2 === 0;
    const slide = `(1-clip((t-${fmt(start)})/0.12,0,1))*${fromLeft ? '-' : ''}${cell.w}`;
    const next = i === cells.length - 1 ? `${out}pre` : `pcov${i}`;
    parts.push(
      `[${current}][pc${i}]overlay=x='${cell.x}+${slide}':y=${cell.y}:` +
        `enable='gte(t,${fmt(start)})'[${next}]`,
    );
    current = next;
  });
  // Flash on the first frame only (single frame, inside density guard).
  parts.push(
    `[${current}]drawbox=x=0:y=0:w=iw:h=ih:color=white@0.85:t=fill:` +
      `enable='lt(t,${fmt(1 / fps)})'[${out}]`,
  );
  return { presetId: 'pop_in_collage', filterComplex: parts.join(';'), outputLabel: out, warnings };
}

// ── Object zoom-through ──────────────────────────────────────────────
/**
 * Scale keyframe into an object (e.g. into a phone screen) as the
 * transition into the next scene. Honest limit: this is a crop-window
 * zoom toward the object box — no segmentation or feathered mask. The
 * masked variant needs subject segmentation upstream; without it, pick
 * objects with clean edges and cut to the next scene on the matched
 * end framing.
 */
export function objectZoomThrough(params: {
  inputLabel: string;
  width: number;
  height: number;
  durationSec: number;
  /** Object centre + size as frame fractions. */
  objectBox: { x: number; y: number; w: number; h: number };
  zoomFactor?: number;
  outputLabel?: string;
}): BuiltPreset {
  params = pick(params, ['inputLabel', 'width', 'height', 'durationSec', 'objectBox', 'zoomFactor', 'outputLabel']);
  const input = label(params?.inputLabel);
  const out = label(params.outputLabel ?? 'vobjzoom');
  reqDim('width', params.width);
  reqDim('height', params.height);
  reqNum('durationSec', params.durationSec, 0.001);
  if (params.zoomFactor !== undefined) reqNum('zoomFactor', params.zoomFactor, 0.001, 100);
  params.objectBox = pick(params.objectBox as Record<string, unknown>, ['x', 'y', 'w', 'h']) as { x: number; y: number; w: number; h: number };
  reqNum('objectBox.x', params.objectBox?.x, -1, 2);
  reqNum('objectBox.y', params.objectBox?.y, -1, 2);
  reqNum('objectBox.w', params.objectBox?.w, 0.001, 2);
  reqNum('objectBox.h', params.objectBox?.h, 0.001, 2);
  const warnings: string[] = [];
  const requestedZoom = params.zoomFactor ?? 3;
  const zoom = clamp(requestedZoom, 1.5, 6);
  if (zoom !== requestedZoom) warnings.push(`object zoom clamped to ${fmt(zoom)}x (1.5–6x; beyond that pixels fall apart)`);
  const cx = clamp(params.objectBox.x + params.objectBox.w / 2, 0.05, 0.95);
  const cy = clamp(params.objectBox.y + params.objectBox.h / 2, 0.05, 0.95);
  const dur = Math.max(0.2, params.durationSec);
  // Smoothstep progress p; crop window shrinks 1→1/zoom around the object.
  const p = `clip(t/${fmt(dur)},0,1)`;
  const smooth = `(${p})*(${p})*(3-2*(${p}))`;
  const scaleExpr = `(1+${fmt(zoom - 1)}*${smooth})`;
  return {
    presetId: 'object_zoom_through',
    // crop w/h cannot vary per frame, so scale up (eval=frame) and crop
    // a fixed output window whose x/y track the object centre.
    filterComplex:
      `[${input}]scale=w='trunc(iw*${scaleExpr}/2)*2':h='trunc(ih*${scaleExpr}/2)*2':eval=frame,` +
      `crop=w=${params.width}:h=${params.height}:` +
      `x='min(max(${fmt(cx)}*iw-ow/2,0),iw-ow)':y='min(max(${fmt(cy)}*ih-oh/2,0),ih-oh)',` +
      `setsar=1,format=yuv420p[${out}]`,
    outputLabel: out,
    warnings,
  };
}

// ── Accent frames ────────────────────────────────────────────────────
export type AccentKind = 'invert_flash' | 'glow_pulse' | 'lens_distort' | 'xray';

const ACCENT_FILTER: Record<AccentKind, string> = {
  invert_flash: 'negate,hue=s=0',
  // Single-stream glow approximation (brightness/saturation lift + soft
  // blur); a true bloom needs a split/screen composite upstream.
  glow_pulse: 'eq=brightness=0.12:saturation=1.45,gblur=sigma=2',
  lens_distort: 'lenscorrection=cx=0.5:cy=0.5:k1=-0.28:k2=0.12',
  xray: 'negate,hue=s=0,eq=contrast=1.35:brightness=0.05',
};
const FLASHING_ACCENTS = new Set<AccentKind>(['invert_flash', 'xray']);

/**
 * 2–6 frame accent treatments on beat hits, density-capped per reel
 * (≤1 accent per 2.5s of reel, flashing kinds ≥0.34s apart). Excess
 * accents are dropped with warnings, never silently kept.
 */
export function accentFrames(params: {
  inputLabel: string;
  fps?: number;
  reelDurationSec: number;
  accents: Array<{ atSec: number; kind: AccentKind; durationFrames?: number }>;
  outputLabel?: string;
}): BuiltPreset & { appliedAccents: number } {
  params = pick(params, ['inputLabel', 'fps', 'reelDurationSec', 'accents', 'outputLabel']);
  const input = label(params?.inputLabel);
  const out = label(params.outputLabel ?? 'vaccent');
  reqNum('reelDurationSec', params.reelDurationSec, 0.001, TRANSITION_MAX_REEL_SEC);
  const rawAccents = snapArray(params.accents);
  if (!rawAccents) throw new Error('accent_frames accents must be an array; preset refused');
  if (rawAccents.length > TRANSITION_MAX_ACCENTS) {
    throw new Error(`accent_frames accents exceed the ${TRANSITION_MAX_ACCENTS} bound; preset refused`);
  }
  // Batch 83: own-enum kind check — 'toString'/'constructor' passed
  // the old `in` check (prototype chain) and crashed; accents past
  // the reel end refuse instead of building a dead graph.
  const ACCENT_KINDS = new Set<string>(['invert_flash', 'glow_pulse', 'lens_distort', 'xray']);
  params.accents = rawAccents.map((raw) => {
    const accent = pick(raw as Record<string, unknown>, ['atSec', 'kind', 'durationFrames']) as {
      atSec: number; kind: AccentKind; durationFrames?: number;
    };
    reqNum('accent.atSec', accent.atSec, 0, TRANSITION_MAX_REEL_SEC);
    if (accent.atSec > params.reelDurationSec) {
      throw new Error('accent.atSec is beyond the reel duration; preset refused');
    }
    if (!ACCENT_KINDS.has(accent.kind as string)) {
      throw new Error('accent kind is corrupt (withheld); preset refused');
    }
    if (accent.durationFrames !== undefined) reqNum('accent.durationFrames', accent.durationFrames, 0.001, 240);
    return accent;
  });
  const fps = reqFps(params.fps);
  const warnings: string[] = [];
  const cap = Math.max(1, Math.floor(params.reelDurationSec / 2.5));
  const sorted = [...params.accents].sort((x, y) => x.atSec - y.atSec);
  const kept: typeof sorted = [];
  let lastFlashAt = -Infinity;
  for (const accent of sorted) {
    if (kept.length >= cap) {
      warnings.push(
        `accent at ${fmt(accent.atSec)}s dropped: density cap is ${cap} per ${fmt(params.reelDurationSec)}s reel`,
      );
      continue;
    }
    if (FLASHING_ACCENTS.has(accent.kind) && accent.atSec - lastFlashAt < MIN_FLASH_INTERVAL_SEC) {
      warnings.push(
        `flashing accent at ${fmt(accent.atSec)}s dropped: inside ${MIN_FLASH_INTERVAL_SEC}s of the previous flash`,
      );
      continue;
    }
    if (FLASHING_ACCENTS.has(accent.kind)) lastFlashAt = accent.atSec;
    kept.push(accent);
  }
  if (kept.length === 0) {
    return {
      presetId: 'accent_frames',
      filterComplex: `[${input}]null[${out}]`,
      outputLabel: out,
      warnings: [...warnings, 'no accents applied'],
      appliedAccents: 0,
    };
  }
  const chain = kept
    .map((accent) => {
      const frames = Math.round(clamp(accent.durationFrames ?? 3, 2, 6));
      const end = accent.atSec + frames / fps;
      // Each filter in the kind's chain gets the same timeline window.
      return ACCENT_FILTER[accent.kind]
        .split(',')
        // Bare filters (negate) need `negate=enable=...`; filters with
        // options take `:enable=...`. Verified against ffmpeg 8.1.
        .map((f) => `${f}${f.includes('=') ? ':' : '='}enable='between(t,${fmt(accent.atSec)},${fmt(end)})'`)
        .join(',');
    })
    .join(',');
  return {
    presetId: 'accent_frames',
    filterComplex: `[${input}]${chain}[${out}]`,
    outputLabel: out,
    warnings,
    appliedAccents: kept.length,
  };
}

// ── Flash pop ────────────────────────────────────────────────────────
/**
 * Entrance exposure spike decaying over ~4 frames, synced to an SFX
 * hit. Whole-frame version (the masked subject-only variant needs
 * segmentation upstream); peak is capped so it reads as a pop, not a
 * white-out, and a single pop sits inside the flash-density guard.
 */
export function flashPop(params: {
  inputLabel: string;
  atSec: number;
  /** Batch 83: when supplied, a pop past the reel end refuses. */
  reelDurationSec?: number;
  fps?: number;
  frames?: number;
  peakBrightness?: number;
  outputLabel?: string;
}): BuiltPreset {
  params = pick(params, ['inputLabel', 'atSec', 'reelDurationSec', 'fps', 'frames', 'peakBrightness', 'outputLabel']);
  const input = label(params?.inputLabel);
  const out = label(params.outputLabel ?? 'vflashpop');
  reqNum('atSec', params.atSec, 0, TRANSITION_MAX_REEL_SEC);
  if (params.reelDurationSec !== undefined) {
    reqNum('reelDurationSec', params.reelDurationSec, 0.001, TRANSITION_MAX_REEL_SEC);
    if (params.atSec > params.reelDurationSec) {
      throw new Error('flash_pop atSec is beyond the reel duration; preset refused');
    }
  }
  if (params.frames !== undefined) reqNum('frames', params.frames, 0.001, 240);
  if (params.peakBrightness !== undefined) reqNum('peakBrightness', params.peakBrightness, -10, 10);
  const fps = reqFps(params.fps);
  const warnings: string[] = [];
  const frames = Math.round(clamp(params.frames ?? 4, 2, 6));
  const peak = clamp(params.peakBrightness ?? 0.32, 0.05, 0.45);
  if (peak !== (params.peakBrightness ?? 0.32)) warnings.push(`flash_pop peak capped at ${fmt(peak)}`);
  const steps: string[] = [];
  for (let i = 0; i < frames; i++) {
    const from = params.atSec + i / fps;
    const to = params.atSec + (i + 1) / fps;
    const brightness = peak * (1 - i / frames);
    steps.push(
      `eq=brightness=${fmt(brightness)}:saturation=${fmt(1 + 0.25 * (1 - i / frames))}` +
        `:enable='between(t,${fmt(from)},${fmt(to)})'`,
    );
  }
  return {
    presetId: 'flash_pop',
    filterComplex: `[${input}]${steps.join(',')}[${out}]`,
    outputLabel: out,
    warnings,
  };
}

// ── Speed-ramp gate ──────────────────────────────────────────────────
export interface SpeedRampVerdict {
  verdict: 'allowed' | 'warn' | 'block';
  /** Unique source frames per second after slowdown. */
  effectiveFps: number;
  advice: string[];
  /** Optical-flow interpolation fragment when advised, else null. */
  minterpolateFilter: string | null;
}

/**
 * Gate only — decides whether a slowdown is honest for the source fps.
 * Smooth slow motion wants high-fps capture (120/240) and optical-flow
 * interpolation instead of frame sampling; below that, cap the
 * slowdown or block rather than shipping stutter.
 */
export function speedRampGate(params: {
  sourceFps: number;
  /** >1 = slow motion (2 = half speed), <1 = speed-up. */
  slowdownFactor: number;
  targetFps?: number;
}): SpeedRampVerdict {
  try {
    params = pick(params, ['sourceFps', 'slowdownFactor', 'targetFps']);
  } catch {
    return {
      verdict: 'block', effectiveFps: 0,
      advice: ['source fps / slowdown factor missing or invalid; probe the clip before offering a ramp'],
      minterpolateFilter: null,
    };
  }
  const targetFps = params?.targetFps ?? 25;
  const advice: string[] = [];
  if (!fin(targetFps) || targetFps <= 0 || targetFps > 240) {
    return {
      verdict: 'block',
      effectiveFps: 0,
      advice: ['target fps missing or invalid; probe the clip before offering a ramp'],
      minterpolateFilter: null,
    };
  }
  const minterpolateFilter =
    `minterpolate=fps=${fmt(targetFps)}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`;
  if (!fin(params.sourceFps) || params.sourceFps <= 0 || params.sourceFps > 1000
    || !fin(params.slowdownFactor) || params.slowdownFactor <= 0 || params.slowdownFactor > 100) {
    return {
      verdict: 'block',
      effectiveFps: 0,
      advice: ['source fps / slowdown factor missing or invalid; probe the clip before offering a ramp'],
      minterpolateFilter: null,
    };
  }
  const effectiveFps = Math.round((params.sourceFps / params.slowdownFactor) * 10) / 10;
  if (params.slowdownFactor <= 1) {
    return { verdict: 'allowed', effectiveFps, advice: ['speed-up needs no extra frames'], minterpolateFilter: null };
  }
  if (params.sourceFps < 60) {
    advice.push(
      `source is ${fmt(params.sourceFps)}fps: slow-mo options are limited; capture guidance is 120fps+ for action beats`,
    );
  }
  if (effectiveFps >= targetFps) {
    advice.push('enough unique frames for the target rate; time-remap without interpolation');
    return { verdict: 'allowed', effectiveFps, advice, minterpolateFilter: null };
  }
  if (effectiveFps >= targetFps * 0.6) {
    advice.push(
      `only ${effectiveFps} unique fps for a ${targetFps}fps timeline: use optical-flow ` +
        'interpolation (minterpolate, motion-compensated) instead of frame sampling, and judge a render pass before shipping',
    );
    return { verdict: 'warn', effectiveFps, advice, minterpolateFilter };
  }
  advice.push(
    `${effectiveFps} unique fps would stutter badly at ${targetFps}fps even with optical flow; ` +
      `cap slowdown at ${fmt(params.sourceFps / (targetFps * 0.6))}x for this source or re-shoot at higher fps`,
  );
  return { verdict: 'block', effectiveFps, advice, minterpolateFilter: null };
}

// ── Registry ─────────────────────────────────────────────────────────
export const TRANSITION_PRESETS: TransitionPresetMeta[] = [
  {
    id: 'inkblot_match_cut',
    name: 'Inkblot match cut',
    nicheFit: ['product before/after', 'desk-to-outdoors', 'product-in-context'],
    guardrails: [
      'subject-locked matched framing only; no segmentation, unmatched pairs will morph',
      'duration 0.3–1.2s; per-pixel expression is CPU-heavy, keep it short',
      'fallback on old ffmpeg without xfade custom: circleopen (explicit, not silent)',
    ],
  },
  {
    id: 'slow_shutter_swipe',
    name: 'Slow-shutter swipe',
    nicheFit: ['travel', 'fashion', 'sport energy beats'],
    guardrails: ['blur window 3–6 frames at the cut only', 'arc pan punches in 6% (crop), expect slight softness'],
  },
  {
    id: 'flash_cut_montage',
    name: 'Flash-cut montage',
    nicheFit: ['product detail montage', 'fashion angles', 'food close-ups'],
    guardrails: [
      '4–8 clips of 0.3–0.7s, 1–2 frame white joins',
      'exactly one inverted and one blurred clip, on different clips',
      `flash density ≤${MAX_FLASHES_PER_SEC}/sec, flash starts ≥${MIN_FLASH_INTERVAL_SEC}s apart (photosensitivity)`,
    ],
  },
  {
    id: 'pop_in_collage',
    name: 'Pop-in collage',
    nicheFit: ['vlog recap', 'travel', 'before/after grid'],
    guardrails: ['2–4 panels, staggered entrances', 'single first-frame flash only'],
  },
  {
    id: 'object_zoom_through',
    name: 'Object zoom-through',
    nicheFit: ['phone/app demo', 'product hero'],
    guardrails: ['zoom 1.5–6x', 'no segmentation/feathered mask; needs clean object edges + matched next scene'],
  },
  {
    id: 'accent_frames',
    name: 'Accent frames (invert/glow/lens/xray)',
    nicheFit: ['music-led', 'fashion', 'sport punctuation'],
    guardrails: [
      '2–6 frames per accent, ≤1 accent per 2.5s of reel',
      `flashing kinds ≥${MIN_FLASH_INTERVAL_SEC}s apart`,
      'glow is a single-stream approximation, not true bloom',
    ],
  },
  {
    id: 'flash_pop',
    name: 'Flash pop entrance',
    nicheFit: ['subject/product arrival', 'clone entrance'],
    guardrails: ['exposure spike decays over ~4 frames, peak capped', 'whole-frame; subject-only needs segmentation'],
  },
  {
    id: 'speed_ramp_gate',
    name: 'Speed-ramp gate',
    nicheFit: ['action slow-mo', 'product pour/reveal'],
    guardrails: ['gate only: allowed/warn/block by source fps', 'optical-flow (minterpolate) advised, never frame-sampled stutter'],
  },
];

// ── Render helper (execFile arg array, never a shell string) ─────────
/**
 * Batch 83 graph allowlist: only the builder vocabulary above may
 * render. Source filters (movie/amovie/subtitles/drawtext/…) are
 * not in the set, so a graph cannot name a file or URL; the one
 * source builder graphs use, `color=`, must match the exact
 * template. Expressions stay inside single quotes with a bounded
 * charset (no brackets/backslash/semicolon), labels are bounded,
 * and screened text refuses the whole graph.
 */
const RENDER_FILTERS = new Set([
  'xfade', 'crop', 'scale', 'boxblur', 'format', 'setsar', 'trim',
  'setpts', 'negate', 'hue', 'tmix', 'gblur', 'fps', 'color',
  'concat', 'split', 'overlay', 'drawbox', 'lenscorrection', 'eq',
  'null',
]);
function splitOutsideQuotes(text: string, sep: string): string[] | null {
  const parts: string[] = [];
  let cur = '';
  let inQuote = false;
  for (const ch of text) {
    if (ch === "'") inQuote = !inQuote;
    if (ch === sep && !inQuote) { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (inQuote) return null;
  parts.push(cur);
  return parts;
}
export function isRenderGraphAllowed(graph: unknown, outputLabel: string): boolean {
  if (typeof graph !== 'string' || !graph.trim()
    || graph.length > TRANSITION_MAX_GRAPH_CHARS
    || /\bNaN\b|Infinity/.test(graph)
    // Whole-graph screened-text check false-positives on numeric
    // graphs (white@0.85 reads as an email); the allowlist charset
    // is the control, plus a guarantee-claim word refusal.
    || /\bguarantee[ds]?\b/i.test(graph)
    // eslint-disable-next-line no-control-regex
    || /[\u0000-\u001f\u007f-\u009f\\]/.test(graph)) return false;
  const chains = splitOutsideQuotes(graph, ';');
  if (!chains || chains.length === 0 || chains.length > 128) return false;
  let sawOutput = false;
  for (const rawChain of chains) {
    const chain = rawChain.trim();
    if (!chain) return false;
    const m = chain.match(/^((?:\[[A-Za-z0-9_]{1,32}\]|\[\d{1,2}:[va]\])*)([\s\S]*?)((?:\[[A-Za-z0-9_]{1,32}\])*)$/);
    if (!m || !m[2]) return false;
    if (m[3].includes(`[${outputLabel}]`)) sawOutput = true;
    const filters = splitOutsideQuotes(m[2], ',');
    if (!filters || filters.length === 0 || filters.length > 64) return false;
    for (const rawFilter of filters) {
      const filter = rawFilter.trim();
      const fm = filter.match(/^([a-z][a-z0-9_]*)(?:=([\s\S]*))?$/);
      if (!fm || !RENDER_FILTERS.has(fm[1])) return false;
      const opts = fm[2] ?? '';
      if (fm[1] === 'color') {
        if (!/^c=(?:white|black|red|green|blue|yellow|[a-z]{3,20}|0x[0-9a-fA-F]{6}):s=\d{2,4}x\d{2,4}:r=\d{1,3}(?:\.\d+)?(?::d=\d+(?:\.\d+)?)?$/.test(opts)) return false;
        continue;
      }
      if (fm[1] === 'xfade') {
        const tm = opts.match(/(?:^|:)transition=([a-z]+)(?::|$)/);
        if (!tm || !['custom', 'fade', 'smoothleft', 'smoothright', 'circleopen', 'circleclose'].includes(tm[1])) return false;
      }
      if (fm[1] === 'concat' && !/^n=\d{1,2}:v=[01]:a=[01]$/.test(opts)) return false;
      if (fm[1] === 'split' && !/^\d{1,2}$/.test(opts)) return false;
      // Outside quotes: no path/URL/bracket/whitespace characters.
      // Inside quotes: bounded expression charset only.
      let inQuote = false;
      for (const ch of opts) {
        if (ch === "'") { inQuote = !inQuote; continue; }
        if (inQuote) {
          if (!/[A-Za-z0-9_.,()+\-*/%<>=!&|?: ]/.test(ch)) return false;
        } else if (!/[A-Za-z0-9_=:.+\-*/%(),@]/.test(ch)) return false;
      }
      if (inQuote) return false;
      if (/\b(movie|amovie|subtitles|drawtext|lavfi|file|https?)\b/i.test(opts)) return false;
    }
  }
  return sawOutput;
}
/** The one lavfi source a preset render may synthesise. */
const LAVFI_COLOR = /^color=c=(?:white|black|red|green|blue|yellow|[a-z]{3,20}|0x[0-9a-fA-F]{6}):s=\d{2,4}x\d{2,4}(?::r=\d{1,3}(?:\.\d+)?)?(?::d=\d+(?:\.\d+)?)?$/;

export async function renderPresetGraph(params: {
  inputs: Array<{ lavfi?: string; path?: string; durationSec?: number }>;
  filterComplex: string;
  outputLabel: string;
  outputPath: string;
  fps?: number;
  timeoutMs?: number;
}): Promise<{ outputPath: string; args: string[] }> {
  params = pick(params, ['inputs', 'filterComplex', 'outputLabel', 'outputPath', 'fps', 'timeoutMs']);
  const rawInputs = snapArray(params.inputs);
  if (!rawInputs || rawInputs.length === 0
    || rawInputs.length > TRANSITION_MAX_RENDER_INPUTS) {
    throw new Error(`renderPresetGraph needs 1..${TRANSITION_MAX_RENDER_INPUTS} inputs; refused`);
  }
  const outLabel = label(params.outputLabel);
  if (!isSafeLocalStagedPath(params.outputPath)
    || !params.outputPath.endsWith('.mp4')
    || /(?:^|[\\/])-[^\\/]*$/.test(params.outputPath)) {
    throw new Error('renderPresetGraph output must be a safe local .mp4 path (withheld); refused');
  }
  if (!isRenderGraphAllowed(params.filterComplex, outLabel)) {
    throw new Error('renderPresetGraph filter graph is not in the builder allowlist (withheld); refused');
  }
  if (params.fps !== undefined) reqFps(params.fps);
  if (params.timeoutMs !== undefined) {
    reqNum('timeoutMs', params.timeoutMs, 1, TRANSITION_MAX_RENDER_TIMEOUT_MS);
  }
  const inputs = rawInputs.map((raw) => {
    const input = pick(raw as Record<string, unknown>, ['lavfi', 'path', 'durationSec']) as {
      lavfi?: string; path?: string; durationSec?: number;
    };
    const hasLavfi = typeof input.lavfi === 'string' && input.lavfi.length > 0;
    const hasPath = typeof input.path === 'string' && input.path.length > 0;
    if (hasLavfi === hasPath) {
      throw new Error('each input needs exactly one of lavfi or path; refused');
    }
    if (hasLavfi && !LAVFI_COLOR.test(input.lavfi as string)) {
      throw new Error('lavfi input is not an allowlisted colour source (withheld); refused');
    }
    if (hasPath && !isSafeLocalStagedPath(input.path)) {
      throw new Error('input path is not a safe local path (withheld); refused');
    }
    if (input.durationSec !== undefined) {
      reqNum('input.durationSec', input.durationSec, 0.001, TRANSITION_MAX_REEL_SEC);
    }
    return input;
  });
  const args: string[] = ['-y', '-v', 'error'];
  for (const input of inputs) {
    if (input.lavfi) {
      args.push('-f', 'lavfi');
      if (input.durationSec) args.push('-t', fmt(input.durationSec));
      args.push('-i', input.lavfi);
    } else {
      if (input.durationSec) args.push('-t', fmt(input.durationSec));
      args.push('-i', input.path as string);
    }
  }
  args.push(
    '-filter_complex', params.filterComplex,
    '-map', `[${outLabel}]`,
    '-an',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
    '-pix_fmt', 'yuv420p', '-r', fmt(params.fps ?? 25),
    '-movflags', '+faststart',
    params.outputPath,
  );
  try {
    await execFileAsync('ffmpeg', args, {
      timeout: params.timeoutMs ?? 120_000,
      maxBuffer: 8 * 1024 * 1024,
    });
  } catch {
    // ffmpeg stderr can echo paths/graph text — never forwarded.
    throw new Error('renderPresetGraph ffmpeg render failed (detail withheld)');
  }
  return { outputPath: params.outputPath, args };
}
