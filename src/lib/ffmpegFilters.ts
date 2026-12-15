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
 * Builders fail closed (batch 29, fixing batch-28 defect 1 at source):
 * corrupt/non-finite geometry, unknown transitions/easings, unlisted
 * expression variables, empty/out-of-range zoom keyframes, speed-ramp
 * overlaps and out-of-range safe-zone guides THROW instead of emitting
 * a NaN/clamped/substituted filter string that fails (or worse,
 * injects) at render time after generation quota is spent. Finite
 * creative parameters with a documented clamp (xfade duration capped
 * at half the shorter clip, overlay position clamped into the safe
 * zone by the expression itself) keep clamping.
 * Batch 48A (batch47 hunt #4): opacity with no alpha/fade throws
 * instead of emitting a format-only no-op; blur-fill and safe-zone
 * guides require explicit bounded frame dims (no silent 1080x1920
 * default, no odd/huge dims silently evened); luma/blur parameters
 * outside range throw instead of clamping; guide insets scale with
 * the supplied frame instead of emitting 1080 geometry.
 * Batch 96 owner fix 4 (batch95 hunt #4): xfade totals require
 * exactly one transition per join, each at most half the shorter
 * neighbouring clip; speed segments under 0.05s throw instead of
 * emitting an empty trim; overlay/frame dims and safe-zone
 * reserves must be integers; inputs/keyframes/segments snapshot
 * getter-safely (throwing getters throw a generic withheld
 * error, never echoing).
 * Batch 61 (batch60 hunt #3): zoom/focal output dims and durations
 * bounded (1e9x1e9 / d=6e10 frames was a render DoS), xfade step
 * durations bounded (5e8s), speed-ramp hasAudio must be an exact
 * boolean (string 'false' rendered audio), empty xfade totals
 * throw instead of 0, and errors never echo the rejected
 * transition/variable/value text.
 */

const clamp = (n: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, n));
const f3 = (n: number): string => n.toFixed(3);
const even = (n: number): number => Math.max(2, Math.round(n) - (Math.round(n) % 2));

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function requireFinite(label: string, v: unknown): number {
  // Batch 61: never echo a non-number value (a phone-shaped string
  // in a numeric field leaked verbatim); numbers are safe to name.
  if (!finite(v)) {
    throw new Error(
      `${label} must be a finite number, got ${typeof v === 'number' ? String(v) : typeof v}.`);
  }
  return v;
}
function requireRange(label: string, v: unknown, lo: number, hi: number): number {
  const n = requireFinite(label, v);
  if (n < lo || n > hi) throw new Error(`${label} must be a finite positive/non-negative number between ${lo} and ${hi}, got ${n}.`);
  return n;
}
function requirePositive(label: string, v: unknown): number {
  const n = requireFinite(label, v);
  if (n <= 0) throw new Error(`${label} must be positive, got ${n}.`);
  return n;
}
function requireNonNegative(label: string, v: unknown): number {
  const n = requireFinite(label, v);
  if (n < 0) throw new Error(`${label} must be non-negative, got ${n}.`);
  return n;
}

function requireRecord(label: string, v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) {
    throw new Error(`${label} params are corrupt — refusing to emit a filter from garbage.`);
  }
  return v as Record<string, unknown>;
}
/** Getter-safe snapshot (batch 96): never invoke accessors. */
function snapField(
  obj: unknown, key: string,
): { value: unknown; corrupt: boolean } {
  if (typeof obj !== 'object' || obj === null) {
    return { value: undefined, corrupt: false };
  }
  try {
    let cur: object | null = obj as object;
    for (let depth = 0; cur && depth < 6; depth++) {
      const desc = Object.getOwnPropertyDescriptor(cur, key);
      if (desc) {
        return 'value' in desc
          ? { value: desc.value, corrupt: false }
          : { value: undefined, corrupt: true };
      }
      cur = Object.getPrototypeOf(cur) as object | null;
    }
  } catch { return { value: undefined, corrupt: true }; }
  return { value: undefined, corrupt: false };
}
const corruptWithheld = (label: string): Error => new Error(
  `${label} params are corrupt/unreadable — withheld, refusing to emit a filter from garbage.`);
/** Snapshot named fields of a params record; accessor = corrupt. */
function snapRecord<T extends object>(
  label: string, input: T, keys: readonly string[],
): T {
  requireRecord(label, input);
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const s = snapField(input, key);
    if (s.corrupt) throw corruptWithheld(label);
    out[key] = s.value;
  }
  return out as T;
}
/** Snapshot array entries getter-safely (index accessors corrupt). */
function snapArray(label: string, value: unknown): unknown[] {
  if (!Array.isArray(value)) throw corruptWithheld(label);
  let length: number;
  try { length = value.length; } catch { throw corruptWithheld(label); }
  if (!Number.isInteger(length) || length < 0 || length > 1000) {
    throw corruptWithheld(label);
  }
  const out: unknown[] = [];
  for (let i = 0; i < length; i++) {
    const s = snapField(value, String(i));
    if (s.corrupt) throw corruptWithheld(label);
    out.push(s.value);
  }
  return out;
}
/** Explicit frame dim: integer, even (H.264), bounded. No defaults. */
function requireFrameDim(label: string, v: unknown): number {
  if (!Number.isInteger(v) || (v as number) < 16 || (v as number) > 7680
      || (v as number) % 2 !== 0) {
    throw new Error(
      `${label} must be a finite explicit even integer in 16..7680; ` +
        'refusing to default or silently even the frame geometry.'
    );
  }
  return v as number;
}

/** Integer pixel dim/reserve in range; fractional geometry throws. */
function requireIntDim(label: string, v: unknown, lo: number, hi: number): number {
  const n = requireRange(label, v, lo, hi);
  if (!Number.isInteger(n)) {
    throw new Error(`${label} must be an integer pixel value, got ${n}; refusing fractional frame geometry.`);
  }
  return n;
}

export type Easing = 'linear' | 'ease_in' | 'ease_out' | 'ease_in_out';
const EASINGS: readonly string[] = ['linear', 'ease_in', 'ease_out', 'ease_in_out'];

/**
 * Expression variables a caller may name. Anything else is rejected,
 * never interpolated: variable names reach the filter string unescaped,
 * so a plan/provider-supplied name would be filter injection
 * (e.g. `p);movie=/etc/passwd[p`).
 */
export const EXPRESSION_VARS = Object.freeze(['p', 't', 'n', 'on', 'iw', 'ih', 'W', 'H', 'w', 'h'] as const);

function requireEasing(easing: Easing): Easing {
  if (!EASINGS.includes(easing)) {
    throw new Error(`Unknown easing (known: ${EASINGS.join(', ')}); rejected value withheld.`);
  }
  return easing;
}

/** Internal: `p` is a builder-constructed expression, already validated. */
function easingExprRaw(easing: Easing, p: string): string {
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

/** Easing as an ffmpeg expression over progress variable `p` (0..1). */
export function easingExpr(easing: Easing, p = 'p'): string {
  requireEasing(easing);
  if (!(EXPRESSION_VARS as readonly string[]).includes(p)) {
    throw new Error(
      `Expression variable is not allow-listed (${EXPRESSION_VARS.join(', ')}); ` +
        'refusing to interpolate it into a filter string (rejected value withheld).'
    );
  }
  return easingExprRaw(easing, p);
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
/** Validate + sort keyframes; corrupt entries throw, never silently drop. */
function checkedKeyframes(keyframes: Keyframe[], label: string): Keyframe[] {
  if (!Array.isArray(keyframes)) {
    throw new Error(`${label} needs at least one keyframe; an empty set would emit a constant/zero expression.`);
  }
  const entries = snapArray(label, keyframes);
  if (entries.length === 0) {
    throw new Error(`${label} needs at least one keyframe; an empty set would emit a constant/zero expression.`);
  }
  if (entries.length > 100) {
    throw new Error(`${label} has over 100 keyframes — expression size bounded, refusing a render DoS filter.`);
  }
  const kfs = entries.map((raw, i) => {
    const k = (typeof raw === 'object' && raw !== null)
      ? snapRecord(label, raw as Keyframe, ['tSec', 'value'])
      : { tSec: undefined, value: undefined } as unknown as Keyframe;
    return {
      // Bounds keep f3() in plain-decimal territory (no 1e+21 in a filter).
      tSec: requireRange(`${label}[${i}].tSec`, k.tSec, 0, 1_000_000),
      value: requireRange(`${label}[${i}].value`, k.value, -1_000_000, 1_000_000),
    };
  });
  kfs.sort((a, b) => a.tSec - b.tSec);
  for (let i = 1; i < kfs.length; i++) {
    if (kfs[i].tSec - kfs[i - 1].tSec < 0.001) {
      // Sub-millisecond spacing would format the segment span as 0.000
      // and divide by zero inside the expression.
      throw new Error(`${label} keyframe times must strictly increase by at least 0.001s (got ${kfs[i - 1].tSec}s then ${kfs[i].tSec}s).`);
    }
  }
  return kfs;
}

/** Internal: `timeExpr` is builder-constructed from validated numbers. */
function keyframeExprRaw(kfs: Keyframe[], easing: Easing, timeExpr: string): string {
  if (kfs.length === 1) return f3(kfs[0].value);
  let expr = f3(kfs[kfs.length - 1].value);
  for (let i = kfs.length - 2; i >= 0; i--) {
    const a = kfs[i];
    const b = kfs[i + 1];
    const span = b.tSec - a.tSec;
    const p = `((${timeExpr}-${f3(a.tSec)})/${f3(span)})`;
    const seg = `(${f3(a.value)}+(${f3(b.value - a.value)})*${easingExprRaw(easing, p)})`;
    expr = `if(lt(${timeExpr},${f3(b.tSec)}),${seg},${expr})`;
  }
  return `if(lt(${timeExpr},${f3(kfs[0].tSec)}),${f3(kfs[0].value)},${expr})`;
}

export function keyframeExpr(
  keyframes: Keyframe[],
  easing: Easing = 'ease_in_out',
  timeVar = 't'
): string {
  requireEasing(easing);
  if (!(EXPRESSION_VARS as readonly string[]).includes(timeVar)) {
    throw new Error(
      `Expression variable is not allow-listed (${EXPRESSION_VARS.join(', ')}); ` +
        'refusing to interpolate it into a filter string (rejected value withheld).'
    );
  }
  return keyframeExprRaw(checkedKeyframes(keyframes, 'keyframes'), easing, timeVar);
}

// ── Transitions (xfade) ──────────────────────────────────────────────

/** xfade transitions we expose; all exist in stock ffmpeg >= 4.3. */
export const XFADE_TRANSITIONS = Object.freeze([
  'fade', 'fadeblack', 'fadewhite', 'dissolve', 'pixelize',
  'slideleft', 'slideright', 'slideup', 'slidedown',
  'wipeleft', 'wiperight', 'wipeup', 'wipedown',
  'circleopen', 'circleclose', 'smoothleft', 'smoothright',
] as const);
export type XfadeTransition = (typeof XFADE_TRANSITIONS)[number];

export interface XfadeStep {
  filter: string;
  /** Offset (s) at which this transition starts in the output timeline. */
  offsetSec: number;
  durationSec: number;
}

/**
 * One xfade step. Unknown transitions and corrupt clip durations throw
 * (no silent "fade" substitution, no NaN filter). A finite requested
 * duration is still clamped to at most half the shorter clip (xfade
 * fails/garbles when the transition eats a whole clip).
 */
export function buildXfadeStep(rawInput: {
  transition: string;
  /** Duration of the accumulated output before this clip. */
  accumulatedSec: number;
  nextClipSec: number;
  durationSec?: number;
}): XfadeStep {
  const input = snapRecord('xfade', rawInput,
    ['transition', 'accumulatedSec', 'nextClipSec', 'durationSec']);
  if (!(XFADE_TRANSITIONS as readonly string[]).includes(input.transition)) {
    throw new Error(
      `Unknown xfade transition (known: ${XFADE_TRANSITIONS.join(', ')}); ` +
        'refusing to silently substitute "fade" (rejected value withheld).'
    );
  }
  // Batch 61: step durations bounded — 5e8s steps were a render DoS.
  const accumulatedSec = requireRange('xfade accumulatedSec', input.accumulatedSec, 0.01, 600);
  const nextClipSec = requireRange('xfade nextClipSec', input.nextClipSec, 0.01, 600);
  const requested = input.durationSec === undefined
    ? 0.4
    : requireRange('xfade durationSec', input.durationSec, 0.01, 10);
  const halfShorter = Math.min(accumulatedSec, nextClipSec) / 2;
  if (halfShorter < 0.05) {
    throw new Error(
      `Clips of ${accumulatedSec}s/${nextClipSec}s are too short for an xfade ` +
        '(transition would eat a whole clip); use a hard cut.'
    );
  }
  const durationSec = clamp(requested, 0.05, halfShorter);
  const offsetSec = accumulatedSec - durationSec;
  return {
    filter: `xfade=transition=${input.transition}:duration=${f3(durationSec)}:offset=${f3(offsetSec)}`,
    offsetSec: Math.round(offsetSec * 1000) / 1000,
    durationSec: Math.round(durationSec * 1000) / 1000,
  };
}

/** Total output duration of clips joined by xfade overlaps. */
export function xfadeTotalDuration(clipSecs: number[], transitionSecs: number[]): number {
  if (!Array.isArray(clipSecs) || !Array.isArray(transitionSecs)) {
    throw new Error('xfadeTotalDuration needs clip and transition duration arrays.');
  }
  const clipEntries = snapArray('xfadeTotalDuration clipSecs', clipSecs);
  const transitionEntries = snapArray(
    'xfadeTotalDuration transitionSecs', transitionSecs);
  // Batch 61: empty clips totalled 0 (a zero-length reel read as a
  // plan); counts/durations bounded against render DoS.
  if (clipEntries.length === 0 || clipEntries.length > 100
    || transitionEntries.length > 100) {
    throw new Error('xfadeTotalDuration needs 1..100 clips and transitions must not exceed one per join; empty/oversize plans are corrupt, never a 0s total.');
  }
  const clips = clipEntries.map(
    (b, i) => requireRange(`clipSecs[${i}]`, b, 0.01, 600));
  const transitions = transitionEntries.map(
    (b, i) => requireRange(`transitionSecs[${i}]`, b, 0, 10));
  // Batch 96: exactly one transition per join — fewer transitions
  // than joins previously totalled silently (a missing join read
  // as a hard cut in the total), and a per-join transition longer
  // than half the shorter neighbouring clip ate the short clip
  // ([1,100] with a 10s join totalled 91).
  if (transitions.length !== clips.length - 1) {
    throw new Error('xfadeTotalDuration transitions must not exceed one per join and must not be missing a join; exactly one transition per join is required, never a silent total.');
  }
  for (let i = 0; i < transitions.length; i++) {
    const halfShorter = Math.min(clips[i], clips[i + 1]) / 2;
    if (transitions[i] > halfShorter) {
      throw new Error(
        `xfade transitionSecs[${i}] (${transitions[i]}s) exceeds half the shorter neighbouring clip (${halfShorter}s); the transition would eat a whole clip — use a hard cut or a shorter transition.`);
    }
  }
  const total = clips.reduce((a, b) => a + b, 0)
    - transitions.reduce((a, b) => a + b, 0);
  return Math.round(total * 1000) / 1000;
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
export function buildKeyframedZoom(rawInput: {
  keyframes: Keyframe[]; // value = zoom factor, 1 = full frame
  fps?: number;
  outWidth?: number;
  outHeight?: number;
  focalXNorm?: number;
  focalYNorm?: number;
  easing?: Easing;
  durationSec: number;
}): string {
  const input = snapRecord('zoom', rawInput, ['keyframes', 'fps',
    'outWidth', 'outHeight', 'focalXNorm', 'focalYNorm', 'easing',
    'durationSec']);
  const fps = input.fps === undefined ? 25 : requireRange('zoom fps', input.fps, 1, 60);
  // Batch 61: output dims/duration bounded (1e9x1e9, d=6e10 DoS).
  const w = input.outWidth === undefined ? 1080 : requireFrameDim('zoom outWidth', input.outWidth);
  const h = input.outHeight === undefined ? 1920 : requireFrameDim('zoom outHeight', input.outHeight);
  const durationSec = requireRange('zoom durationSec', input.durationSec, 0.01, 600);
  const frames = Math.max(1, Math.round(durationSec * fps));
  // Empty keyframes used to emit zoompan z='0' (division by zoom in the
  // x/y expressions); values outside 1-3 were silently clamped. Both
  // throw now — zoompan cannot zoom out below 1.
  const kfs = checkedKeyframes(input.keyframes, 'zoom keyframes').map((k, i) => ({
    tSec: k.tSec,
    value: requireRange(`zoom keyframes[${i}].value`, k.value, 1, 3),
  }));
  const zoom = keyframeExprRaw(kfs, requireEasing(input.easing ?? 'ease_in_out'), `(on/${fps})`);
  const fx = input.focalXNorm === undefined ? 0.5 : requireRange('zoom focalXNorm', input.focalXNorm, 0, 1);
  const fy = input.focalYNorm === undefined ? 0.5 : requireRange('zoom focalYNorm', input.focalYNorm, 0, 1);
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
export function buildKeyframedOverlay(rawInput: {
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
  const input = snapRecord('overlay', rawInput, ['xKeyframes',
    'yKeyframes', 'easing', 'outWidth', 'outHeight', 'overlayWidth',
    'overlayHeight', 'safeRightPx', 'safeBottomPx']);
  // Batch 96: integer pixel geometry — fractional dims/reserves
  // previously emitted fractional max bounds in the expression.
  const w = input.outWidth === undefined ? 1080
    : requireIntDim('overlay outWidth', input.outWidth, 16, 7680);
  const h = input.outHeight === undefined ? 1920
    : requireIntDim('overlay outHeight', input.outHeight, 16, 7680);
  const overlayWidth = requireIntDim('overlay overlayWidth', input.overlayWidth, 1, 7680);
  const overlayHeight = requireIntDim('overlay overlayHeight', input.overlayHeight, 1, 7680);
  const safeRightPx = input.safeRightPx === undefined
    ? 150 : requireIntDim('overlay safeRightPx', input.safeRightPx, 0, 7680);
  const safeBottomPx = input.safeBottomPx === undefined
    ? 330 : requireIntDim('overlay safeBottomPx', input.safeBottomPx, 0, 7680);
  if (overlayWidth + safeRightPx > w || overlayHeight + safeBottomPx > h) {
    throw new Error(
      `Overlay ${overlayWidth}x${overlayHeight} plus safe-zone reserves ` +
        `(${safeRightPx}px right, ${safeBottomPx}px bottom) does not fit the ${w}x${h} frame; ` +
        'it would be pinned under platform UI.'
    );
  }
  const maxX = w - overlayWidth - safeRightPx;
  const maxY = h - overlayHeight - safeBottomPx;
  const x = keyframeExpr(input.xKeyframes, input.easing, 't');
  const y = keyframeExpr(input.yKeyframes, input.easing, 't');
  return `overlay=x='min(max(${x},0),${maxX})':y='min(max(${y},0),${maxY})':eval=frame`;
}

/**
 * Opacity ramps. Honest limit: ffmpeg has no arbitrary alpha keyframe
 * curve on a plain stream; fade in/out (with curve) + constant alpha
 * via colorchannelmixer is what exists. Alpha needs yuva420p.
 */
export function buildOpacityFilter(rawInput: {
  fadeInSec?: number;
  fadeOutStartSec?: number;
  fadeOutSec?: number;
  constantAlpha?: number; // 0..1
}): string {
  const input = snapRecord('opacity', rawInput,
    ['fadeInSec', 'fadeOutStartSec', 'fadeOutSec', 'constantAlpha']);
  const parts = ['format=yuva420p'];
  if (input.constantAlpha !== undefined) {
    parts.push(`colorchannelmixer=aa=${f3(requireRange('opacity constantAlpha', input.constantAlpha, 0, 1))}`);
  }
  // Corrupt values throw instead of being silently omitted (NaN fade)
  // or emitted (st=NaN). Batch 48A: fade lengths outside 0.05..5s
  // throw instead of clamping, and an opacity request with no alpha
  // and no fade throws instead of emitting a format-only no-op that
  // reads as an applied opacity effect.
  const fadeLen = (label: string, v: number | undefined): number => {
    if (v === undefined) return 0;
    const n = requireRange(label, v, 0, 5);
    if (n > 0 && n < 0.05) {
      throw new Error(`${label} must be 0 or between 0.05 and 5, got ${n}; refusing to clamp it.`);
    }
    return n;
  };
  const fadeInSec = fadeLen('opacity fadeInSec', input.fadeInSec);
  const fadeOutSec = fadeLen('opacity fadeOutSec', input.fadeOutSec);
  const fadeOutStartSec = input.fadeOutStartSec === undefined
    ? undefined : requireRange('opacity fadeOutStartSec', input.fadeOutStartSec, 0, 3600);
  if (fadeInSec > 0) {
    parts.push(`fade=t=in:st=0:d=${f3(fadeInSec)}:alpha=1`);
  }
  if (fadeOutSec > 0) {
    if (fadeOutStartSec === undefined) {
      throw new Error('opacity fadeOutSec needs a fadeOutStartSec; refusing to guess or silently drop the fade.');
    }
    parts.push(
      `fade=t=out:st=${f3(fadeOutStartSec)}:d=${f3(fadeOutSec)}:alpha=1`
    );
  }
  if (parts.length === 1) {
    throw new Error(
      'opacity needs a constantAlpha or a fade — refusing to emit a format-only no-op as an opacity filter.'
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
 * a cliff outside 0.5..2 per stage, so decompose into chained stages.
 * Speeds outside 0.25-4 throw instead of silently clamping (a clamped
 * audio speed desyncs from the setpts video speed). */
export function atempoChain(speed: number): string {
  let remaining = requireRange('atempo speed', speed, 0.25, 4);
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
 * sorted; gaps are the caller's editorial choice (footage between
 * segments is dropped), but overlaps, negative starts and speeds
 * outside 0.25-4 throw — they used to duplicate footage, emit negative
 * trims, or silently clamp speed and desync the reported duration.
 */
export function buildSpeedRamp(rawInput: {
  segments: SpeedSegment[];
  hasAudio: boolean;
  fps?: number;
}): SpeedRampPlan {
  const input = snapRecord('speed ramp', rawInput,
    ['segments', 'hasAudio', 'fps']);
  // Batch 61: exact boolean — hasAudio 'false' (string) rendered
  // an audio concat for a silent source before.
  if (typeof input.hasAudio !== 'boolean') {
    throw new Error('Speed ramp hasAudio must be an exact boolean; audio presence is never assumed from a truthy value.');
  }
  if (!Array.isArray(input.segments)) {
    throw new Error('Speed ramp needs 1..100 segments.');
  }
  const segmentEntries = snapArray('speed ramp segments', input.segments);
  if (segmentEntries.length === 0 || segmentEntries.length > 100) {
    throw new Error('Speed ramp needs 1..100 segments.');
  }
  const segs = segmentEntries
    .map((raw, i) => {
      const s = (typeof raw === 'object' && raw !== null)
        ? snapRecord('speed ramp segment', raw as SpeedSegment,
          ['startSec', 'endSec', 'speed'])
        : { startSec: undefined, endSec: undefined, speed: undefined } as unknown as SpeedSegment;
      const startSec = requireRange(`speedSegments[${i}].startSec`, s.startSec, 0, 600);
      const endSec = requireRange(`speedSegments[${i}].endSec`, s.endSec, 0, 600);
      if (endSec <= startSec) {
        throw new Error(`speedSegments[${i}] must end after it starts (got ${startSec}s-${endSec}s).`);
      }
      // Batch 96: sub-0.05s segments previously emitted an empty
      // trim (trim=start=0.000:end=0.000, outputDurationSec 0).
      if (endSec - startSec < 0.05) {
        throw new Error(`speedSegments[${i}] is under 0.05s (${startSec}s-${endSec}s); refusing to emit an empty trim.`);
      }
      return { startSec, endSec, speed: requireRange(`speedSegments[${i}].speed`, s.speed, 0.25, 4) };
    })
    .sort((a, b) => a.startSec - b.startSec);
  for (let i = 1; i < segs.length; i++) {
    if (segs[i].startSec < segs[i - 1].endSec) {
      throw new Error(
        `Speed segments overlap (${segs[i - 1].startSec}s-${segs[i - 1].endSec}s then ` +
          `${segs[i].startSec}s-${segs[i].endSec}s); concat would duplicate footage.`
      );
    }
  }
  const fps = input.fps === undefined ? 25 : requireRange('speed ramp fps', input.fps, 1, 60);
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
export function buildFocalCropScale(rawInput: {
  srcWidth: number;
  srcHeight: number;
  focalXNorm?: number;
  focalYNorm?: number;
  outWidth?: number;
  outHeight?: number;
}): string {
  const input = snapRecord('focal crop', rawInput, ['srcWidth',
    'srcHeight', 'focalXNorm', 'focalYNorm', 'outWidth', 'outHeight']);
  // Batch 61: source/output dims bounded (1e9 scale target DoS).
  const outW = input.outWidth === undefined ? 1080
    : requireFrameDim('focal crop outWidth', input.outWidth);
  const outH = input.outHeight === undefined ? 1920
    : requireFrameDim('focal crop outHeight', input.outHeight);
  const aspect = outW / outH;
  // Below 16px the crop maths used to silently invent a larger source.
  const srcW = requireRange('focal crop srcWidth', input.srcWidth, 16, 7680);
  const srcH = requireRange('focal crop srcHeight', input.srcHeight, 16, 7680);
  if (!Number.isInteger(srcW) || !Number.isInteger(srcH)) {
    throw new Error('focal crop source dims must be integers; refusing fractional frame geometry.');
  }
  const focalXNorm = input.focalXNorm === undefined
    ? 0.5 : requireRange('focal crop focalXNorm', input.focalXNorm, 0, 1);
  const focalYNorm = input.focalYNorm === undefined
    ? 0.5 : requireRange('focal crop focalYNorm', input.focalYNorm, 0, 1);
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
  const x = Math.round(clamp(focalXNorm * srcW - cropW / 2, 0, srcW - cropW));
  const y = Math.round(clamp(focalYNorm * srcH - cropH / 2, 0, srcH - cropH));
  return `crop=${cropW}:${cropH}:${x}:${y},scale=${outW}:${outH}:flags=lanczos,setsar=1`;
}

/**
 * Blurred-background fill (the standard pro reframe when cropping would
 * cut the subject): blurred full-frame background + sharp foreground
 * fitted inside, centred. filter_complex; input [0:v], output [vfill].
 */
export function buildBlurFillReframe(rawInput: {
  outWidth: number;
  outHeight: number;
  blurSigma?: number;
  darken?: number; // 0..0.8 brightness reduction on background
}): string {
  const input = snapRecord('blur-fill', rawInput,
    ['outWidth', 'outHeight', 'blurSigma', 'darken']);
  // Batch 48A: explicit bounded even dims — missing dims used to
  // silently default 1080x1920 and odd/huge dims were evened/emitted.
  const w = requireFrameDim('blur-fill outWidth', input.outWidth);
  const h = requireFrameDim('blur-fill outHeight', input.outHeight);
  const sigma = input.blurSigma === undefined
    ? 40 : requireRange('blur-fill blurSigma', input.blurSigma, 1, 100);
  const darken = input.darken === undefined
    ? 0.15 : requireRange('blur-fill darken', input.darken, 0, 0.8);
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
export function buildLumaKeyMask(rawInput: {
  threshold?: number; // 0..1
  tolerance?: number;
  softness?: number;
}): string {
  const input = snapRecord('luma key', rawInput,
    ['threshold', 'tolerance', 'softness']);
  // Batch 48A: out-of-range luma params throw, never clamp silently
  // (threshold 5 used to emit threshold=1.000).
  const t = input.threshold === undefined
    ? 0.9 : requireRange('luma key threshold', input.threshold, 0, 1);
  const tol = input.tolerance === undefined
    ? 0.1 : requireRange('luma key tolerance', input.tolerance, 0, 1);
  const soft = input.softness === undefined
    ? 0.05 : requireRange('luma key softness', input.softness, 0, 1);
  return `format=yuva420p,lumakey=threshold=${f3(t)}:tolerance=${f3(tol)}:softness=${f3(soft)}`;
}

/**
 * Safe-zone guide overlay for PREVIEW/QA renders only (never a final
 * export): draws the caption-tray and action-rail occlusion boxes so a
 * human can see what the platform UI will cover.
 */
export function buildSafeZoneGuides(rawInput: {
  outWidth: number;
  outHeight: number;
  trayHeightPx?: number;
  railWidthPx?: number;
  topBarPx?: number;
}): string {
  const input = snapRecord('safe-zone guides', rawInput,
    ['outWidth', 'outHeight', 'trayHeightPx', 'railWidthPx', 'topBarPx']);
  // Batch 48A: explicit bounded frame dims, and the default insets
  // scale with the supplied frame (672/192/288 are the 1080x1920
  // SAFE_ZONES.all values) instead of emitting 1080 geometry on
  // every frame. Guides outside the frame (tray -500, rail 99999)
  // throw instead of drawing off-frame boxes.
  const w = requireFrameDim('safe-zone guides outWidth', input.outWidth);
  const h = requireFrameDim('safe-zone guides outHeight', input.outHeight);
  const inset = (label: string, v: number | undefined, dflt: number, max: number): number => {
    const n = v === undefined ? dflt : requireRange(label, v, 0, max);
    if (!Number.isInteger(n)) throw new Error(`${label} must be an integer, got ${n}.`);
    return n;
  };
  const tray = inset('safe-zone guides trayHeightPx', input.trayHeightPx, Math.round(672 * h / 1920), h);
  const rail = inset('safe-zone guides railWidthPx', input.railWidthPx, Math.round(192 * w / 1080), w);
  const top = inset('safe-zone guides topBarPx', input.topBarPx, Math.round(288 * h / 1920), h);
  const box = (x: number, y: number, bw: number, bh: number, color: string) =>
    `drawbox=x=${x}:y=${y}:w=${bw}:h=${bh}:color=${color}@0.35:t=fill`;
  return [
    box(0, h - tray, w, tray, 'red'),
    box(w - rail, Math.round(h * 0.45), rail, Math.round(h * 0.4), 'orange'),
    box(0, 0, w, top, 'yellow'),
  ].join(',');
}
