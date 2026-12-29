/**
 * Format render seams (15 Dec 2026): renderer wiring for the cycle-3
 * deferred-technique plans in src/lib/deferredTechniques20261215.ts
 * (pipZoomPhotoPlan, diegeticWallTextPlan, depthTransitionPlan,
 * mangaPanelPlan, relightPassPlan, sortedBarRevealPlan). Those plans
 * were advisory only; this module turns a passing plan into a bounded
 * ffmpeg filtergraph (plus an ASS document where text is burned).
 *
 * Caller contract:
 * - Inputs are supplied in order as ffmpeg inputs 0..n-1 and referenced
 *   as [0:v], [1:v], ... Still photos/panels must be looped by the
 *   caller (e.g. -loop 1 -t <duration>) so each input is a video
 *   stream; builders emit trim/setpts/fps/scale/crop/setsar/format
 *   normalization per input, so no caller-side trimming is assumed.
 * - Output is the single label [vout], 1080x1920, 30fps, yuv420p.
 *   Sorted bars need no input (inputCount 0, in-graph color source).
 * - ASS: when assDocument is non-null the caller writes it to a temp
 *   file and splices it by replacing the trailing [vout] with
 *   ",ass='<escaped path>'[vout]" (escape the path like serverRender's
 *   escapePathForAssFilter). Paths are never spliced in this module,
 *   and no user text ever enters the filtergraph: burned text travels
 *   only inside the ASS document via escapeAssText.
 * - Every graph self-checks through verifyFormatSeamGraph (whole-graph
 *   allowlist: builder vocabulary filters only, numeric/enum/bounded
 *   expression args only; no movie/drawtext/sendcmd/subtitles/lut,
 *   no file paths, no user text). A graph that fails its own check
 *   blocks instead of returning.
 *
 * Gates (fail-closed, result-object style, never throws on corrupt or
 * getter input): the cycle-3 plan runs first and any plan 'fail' issue
 * blocks the render; render rules are stricter than plan warnings
 * where noted (flash rate, relight disclosure, depth bounds, render
 * caps). Screened/injection text is withheld with a generic message
 * and never echoed. Licence notes are carried verbatim in disclosures
 * and never cleared. Human approval is required before publish;
 * nothing here publishes, calls a provider, or clears a licence.
 * Figures are caller data only. Clip duration is bounded to (0,30]s.
 */
import {
  pipZoomPhotoPlan, diegeticWallTextPlan, depthTransitionPlan,
  mangaPanelPlan, relightPassPlan, sortedBarRevealPlan,
  type DefIssue,
} from '../src/lib/deferredTechniques20261215';
import { savedIgTextWithheld } from '../src/lib/savedInstagramIntegration20261215';
import { escapeAssText } from '../src/lib/assBuilder';

export const FORMAT_SEAM_WIDTH = 1080;
export const FORMAT_SEAM_HEIGHT = 1920;
export const FORMAT_SEAM_FPS = 30;
const MAX_DURATION_SEC = 30;
/** Flash-safety floor: at most ~3 flashes/sec at render time. */
const MIN_FLASH_SEC = 0.34;

export type FormatSeamId =
  | 'pip_zoom_photo' | 'diegetic_wall_text' | 'depth_transition'
  | 'manga_panel' | 'relight_pass' | 'sorted_bar_reveal';

export interface FormatBeatPacingPlan {
  mode: 'requested' | 'distributed_long_window';
  count: number;
  requestedBeatSec: number;
  effectiveBeatSec: number;
  beatStartsSec: number[];
  sequenceEndSec: number;
  finalHoldSec: number;
  totalSec: number;
  flashesPerSec: number;
}

export interface FormatSeamResult {
  ok: boolean;
  format: FormatSeamId;
  /** Null when blocked. Ends with the single output label [vout]. */
  filterGraph: string | null;
  /** Burned-text document for the caller to splice; null when none/blocked. */
  assDocument: string | null;
  inputCount: number;
  durationSec: number;
  width: typeof FORMAT_SEAM_WIDTH;
  height: typeof FORMAT_SEAM_HEIGHT;
  fps: typeof FORMAT_SEAM_FPS;
  humanApprovalRequired: true;
  publishes: false;
  providerCalls: 0;
  licenceNote: string;
  licenceCleared: false;
  disclosures: string[];
  issues: DefIssue[];
  /** Beat schedule for pip/manga/bars; null for other formats. */
  pacingPlan: FormatBeatPacingPlan | null;
}

const fail = (code: string, message: string): DefIssue =>
  ({ code, severity: 'fail', message });
const warn = (code: string, message: string): DefIssue =>
  ({ code, severity: 'warn', message });
const hasFail = (issues: DefIssue[]) => issues.some((i) => i.severity === 'fail');

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
/** Getter-safe snapshot: each key read once; any throw fails closed. */
function snap(src: unknown, keys: readonly string[]): Record<string, unknown> | null {
  try {
    if (!isRec(src)) return null;
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = src[k];
    return out;
  } catch { return null; }
}
function snapArray(src: unknown, max: number): unknown[] | null {
  try {
    if (!Array.isArray(src) || src.length > max) return null;
    const out: unknown[] = [];
    for (let i = 0; i < src.length; i += 1) out.push(src[i]);
    return out;
  } catch { return null; }
}
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** Bounded numeric formatting for graph args (never exponent form). */
const fmt = (n: number): string => {
  const r = Math.round(n * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
};

/** Filtergraph-injection shapes in any string field block the render. */
const INJECTION_RE = new RegExp(
  '[;\\[\\]\\\\`$|\\u0000-\\u001f\\u007f]'
  + '|\\b(?:movie|drawtext|sendcmd|subtitles|filter_complex|geq|drawbox|overlay'
  + '|zoompan|xfade|displace|colorbalance|vignette|unsharp|scale|crop|pad|trim'
  + '|setpts|split|gradients|ass|lut3d|lut)\\s*=', 'i');

function cleanText(
  v: unknown, max: number, label: string, issues: DefIssue[],
): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max
    || savedIgTextWithheld(v) || INJECTION_RE.test(v)) {
    issues.push(fail('format_seam_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or burned; rewrite it.`));
    return '';
  }
  return v;
}

/** Optional bounded number: absent -> default; present-but-invalid blocks. */
function optNum(
  v: unknown, def: number, lo: number, hi: number,
  code: string, message: string, issues: DefIssue[],
): number {
  if (v === undefined || v === null) return def;
  if (!finiteIn(v, lo, hi)) { issues.push(fail(code, message)); return def; }
  return v;
}
function optDuration(v: unknown, def: number, issues: DefIssue[]): number {
  return optNum(v, def, 0.01, MAX_DURATION_SEC, 'format_seam_duration',
    `Clip duration must be within (0,${MAX_DURATION_SEC}]s.`, issues);
}
function licenceOf(v: unknown, issues: DefIssue[]): string {
  return cleanText(v, 500, 'Licence note', issues);
}

/** Per-input normalization chain body (no labels). */
function normChain(w: number, h: number, durSec: number, startSec = 0): string {
  return `trim=start=${fmt(startSec)}:end=${fmt(startSec + durSec)},setpts=PTS-STARTPTS,fps=${FORMAT_SEAM_FPS},`
    + `scale=w=${w}:h=${h}:force_original_aspect_ratio=increase,crop=w=${w}:h=${h},`
    + 'setsar=1,format=yuv420p';
}
/** Still-frame chain body: first frame scaled/cropped, ready for zoompan. */
function stillChain(w: number, h: number): string {
  return 'trim=end_frame=1,setpts=PTS-STARTPTS,fps=' + FORMAT_SEAM_FPS + ','
    + `scale=w=${w}:h=${h}:force_original_aspect_ratio=increase,crop=w=${w}:h=${h},setsar=1`;
}
/**
 * Zoom expression with global phase: frame `on` of a segment that
 * starts `phaseFrames` into the global timeline zooms exactly as
 * the unchunked frame would (1 + 0.0015*(globalFrame+1), capped),
 * so chunked PiP zoom does not restart at segment boundaries.
 */
const zoomExpr = (phaseFrames: number): string =>
  `z='min(1+0.0015*(on+${phaseFrames + 1}),1.18)'`
  + ":x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'";

/**
 * Global beat timeline for chunked segments (15 Dec 2026): a
 * segment builder call carries timelineOffsetSec (its start on the
 * global format timeline) + timelineDurationSec (whole window);
 * beat schedules (PiP flashes, manga reveals, bar steps) are
 * computed globally and clipped to the segment, never restarted.
 * Absent timeline = single segment at offset 0. Corrupt or
 * out-of-window values fail closed.
 */
function timelineOf(
  s: Record<string, unknown>, durationSec: number, issues: DefIssue[],
): { offsetSec: number; totalSec: number } {
  const offsetSec = optNum(s.timelineOffsetSec, 0, 0, 3600,
    'format_timeline_offset',
    'Timeline offset must be a bounded number of seconds.', issues);
  const totalSec = s.timelineDurationSec === undefined
    || s.timelineDurationSec === null
    ? offsetSec + durationSec
    : optNum(s.timelineDurationSec, durationSec, 0.01, 3600,
        'format_timeline_duration',
        'Timeline duration must be a bounded number of seconds.', issues);
  if (offsetSec + durationSec > totalSec + 0.001) {
    issues.push(fail('format_timeline_window',
      'Segment extends past the global format timeline; fail closed.'));
  }
  return { offsetSec, totalSec };
}

/**
 * Long-sequence beat pacing (15 Dec 2026). Requested flash/beat is
 * the preferred/minimum pace. On a long global window (at least
 * 10s and more than 2.5x the requested sequence) beats distribute
 * across the window instead of finishing in the first seconds:
 * effective beat fills the window minus a disclosed final hold
 * (10% of window, bounded by requested beat..4s). Flash safety is
 * preserved because distribution only ever lengthens beats
 * (effective >= requested >= 0.34s floor enforced by callers), so
 * flashes/sec only falls. Bars already divide the global window;
 * their plan uses the same shape with step = total/(n+1).
 * Schedules are global: chunked segments clip, never restart.
 */
export function planFormatBeatPacing(input: {
  count: number; requestedBeatSec: number; totalSec: number;
  bars?: boolean;
}): FormatBeatPacingPlan {
  const count = Math.max(1, Math.floor(input.count));
  const requested = input.requestedBeatSec;
  const total = input.totalSec;
  if (input.bars) {
    const step = Math.round((total / (count + 1)) * FORMAT_SEAM_FPS)
      / FORMAT_SEAM_FPS;
    return {
      mode: total >= 10 ? 'distributed_long_window' : 'requested',
      count, requestedBeatSec: round3(step),
      effectiveBeatSec: round3(step),
      beatStartsSec: Array.from({ length: count },
        (_v, i) => round3(i * step)),
      sequenceEndSec: round3(count * step),
      finalHoldSec: round3(total - count * step),
      totalSec: round3(total),
      flashesPerSec: round3(step > 0 ? 1 / step : 0),
    };
  }
  const requestedSpan = count * requested;
  const longWindow = total >= 10 && total > requestedSpan * 2.5;
  const finalHold = longWindow
    ? Math.min(4, Math.max(requested, total * 0.1)) : Math.max(0, total - requestedSpan);
  const effective = longWindow
    ? Math.max(requested,
        Math.round(((total - finalHold) / count) * FORMAT_SEAM_FPS)
          / FORMAT_SEAM_FPS)
    : requested;
  return {
    mode: longWindow ? 'distributed_long_window' : 'requested',
    count, requestedBeatSec: round3(requested),
    effectiveBeatSec: round3(effective),
    beatStartsSec: Array.from({ length: count },
      (_v, i) => round3(i * effective)),
    sequenceEndSec: round3(count * effective),
    finalHoldSec: round3(Math.max(0, total - count * effective)),
    totalSec: round3(total),
    flashesPerSec: round3(effective > 0 ? 1 / effective : 0),
  };
}
const round3 = (n: number): number => Math.round(n * 1000) / 1000;
function pacingDisclosure(label: string, plan: FormatBeatPacingPlan): string {
  return plan.mode === 'distributed_long_window'
    ? `Beat pacing plan (${label}): long ${plan.totalSec}s window, so ${plan.count} beats distribute across the full window every ${plan.effectiveBeatSec}s (starts ${plan.beatStartsSec.join(', ')}s; requested pace ${plan.requestedBeatSec}s lengthened, never shortened; ${plan.flashesPerSec} flashes/sec, within the ~3/sec flash-safety cap; minimum holds preserved; final hold ${plan.finalHoldSec}s; global timeline, chunked segments do not restart).`
    : `Beat pacing plan (${label}): ${plan.count} beats every ${plan.effectiveBeatSec}s (starts ${plan.beatStartsSec.join(', ')}s; ${plan.flashesPerSec} flashes/sec, within the ~3/sec flash-safety cap; final hold ${plan.finalHoldSec}s; global timeline, chunked segments do not restart).`;
}


function assTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = s - h * 3600 - m * 60;
  const ss = rest.toFixed(2).padStart(5, '0');
  return `${h}:${String(m).padStart(2, '0')}:${ss}`;
}
interface AssEvent { start: number; end: number; tags: string; text: string }
/** ASS document; text must already be escapeAssText output. */
function assDocument(events: AssEvent[], fontSize: number): string {
  const lines = [
    '[Script Info]',
    'Title: ProofCut format seam',
    'ScriptType: v4.00+',
    `PlayResX: ${FORMAT_SEAM_WIDTH}`,
    `PlayResY: ${FORMAT_SEAM_HEIGHT}`,
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Seam,Arial,${fontSize},&H00FFFFFF,&H0000FFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,3,1,5,40,40,40,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...events.map((e) =>
      `Dialogue: 0,${assTime(e.start)},${assTime(e.end)},Seam,,0,0,0,,{${e.tags}}${e.text}`),
    '',
  ];
  return lines.join('\n');
}
/** escapeAssText throws on screened text; convert to a generic block. */
function escaped(text: string, label: string, issues: DefIssue[]): string {
  try { return escapeAssText(text); } catch {
    issues.push(fail('format_seam_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or burned; rewrite it.`));
    return '';
  }
}

interface SeamDraft {
  format: FormatSeamId;
  graph: string;
  ass: string | null;
  inputCount: number;
  durationSec: number;
  licenceNote: string;
  disclosures: string[];
  issues: DefIssue[];
  pacingPlan?: FormatBeatPacingPlan | null;
}
function finalize(d: SeamDraft): FormatSeamResult {
  const seen = new Set<string>();
  const issues = d.issues.filter((i) => {
    const key = `${i.code}|${i.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  let graph: string | null = d.graph;
  let ass: string | null = d.ass;
  if (!hasFail(issues)) {
    const check = verifyFormatSeamGraph(graph);
    if (!check.ok) {
      issues.push(fail('format_seam_graph_unverified',
        'Built graph failed the whole-graph allowlist self-check; render blocked, graph withheld.'));
    }
  }
  if (hasFail(issues)) { graph = null; ass = null; }
  const disclosures = [
    ...d.disclosures,
    ...(d.licenceNote
      ? [`Licence note (verbatim, not cleared): ${d.licenceNote}`] : []),
    'Licence is not cleared by this seam; human approval required before publish; nothing auto-publishes.',
  ];
  return {
    ok: graph !== null,
    format: d.format,
    filterGraph: graph,
    assDocument: ass,
    inputCount: d.inputCount,
    durationSec: Math.round(d.durationSec * 1000) / 1000,
    width: FORMAT_SEAM_WIDTH,
    height: FORMAT_SEAM_HEIGHT,
    fps: FORMAT_SEAM_FPS,
    humanApprovalRequired: true,
    publishes: false,
    providerCalls: 0,
    licenceNote: d.licenceNote,
    licenceCleared: false,
    disclosures,
    issues,
    pacingPlan: d.pacingPlan ?? null,
  };
}
function corruptDraft(
  format: FormatSeamId, issues: DefIssue[], licenceNote = '',
): FormatSeamResult {
  issues.push(fail('format_seam_corrupt_input',
    'Input corrupt/unbounded — read unmeasured, fail closed.'));
  return finalize({
    format, graph: '', ass: null, inputCount: 0, durationSec: 0,
    licenceNote, disclosures: [], issues,
  });
}

/**
 * 1. PiP zoom photo-sequence. Inputs: photoCount buyer-owned photos
 * (render cap 2-8), looped stills in order. Background is photo 0
 * zoompanning full-frame (darkened); each photo zoompans inside a
 * 450x800 PiP window above the caption band for flashSec (>=0.34s enforced, stricter than
 * the plan warning), with a sharpened (unsharp) re-overlay of itself.
 */
export function buildPipZoomPhotoSeam(input: unknown): FormatSeamResult {
  const s = snap(input, ['photoCount', 'photosBuyerOwned', 'flashSec',
    'sharpenOverlay', 'durationSec', 'licenceNote',
    'timelineOffsetSec', 'timelineDurationSec']);
  if (!s) return corruptDraft('pip_zoom_photo', []);
  const issues: DefIssue[] = [];
  const licenceNote = licenceOf(s.licenceNote, issues);
  const count = finiteIn(s.photoCount, 2, 20) && Number.isInteger(s.photoCount)
    ? s.photoCount : 0;
  const flashSec = optNum(s.flashSec, 0.5, 0.01, 2, 'pip_flash_invalid',
    'Flash duration must be a finite number of seconds.', issues);
  if (flashSec < MIN_FLASH_SEC) {
    issues.push(fail('pip_flash_rate',
      `Flash trims under ${MIN_FLASH_SEC}s exceed ~3 flashes/sec; lengthen flashes (flash-safety, enforced at render).`));
  }
  if (count > 8) {
    issues.push(fail('pip_render_cap',
      'Render cap is 8 photos per PiP sequence; split longer sequences.'));
  }
  const plan = pipZoomPhotoPlan({
    photoCount: s.photoCount, photosBuyerOwned: s.photosBuyerOwned,
    flashSec, sharpenOverlay: true, licenceNote: s.licenceNote,
  });
  issues.push(...plan.issues);
  const n = Math.min(Math.max(count, 2), 8);
  const durationSec = optDuration(s.durationSec, n * flashSec + 0.5, issues);
  const timeline = timelineOf(s, durationSec, issues);
  if (timeline.totalSec < n * flashSec - 0.001) {
    issues.push(fail('pip_duration_short',
      'Global timeline must cover every photo flash window.'));
  }
  const pacing = planFormatBeatPacing({
    count: n, requestedBeatSec: flashSec, totalSec: timeline.totalSec });
  const effectiveFlashSec = pacing.effectiveBeatSec;
  const flashFrames = Math.max(1, Math.round(effectiveFlashSec * FORMAT_SEAM_FPS));
  const totalFrames = Math.max(1, Math.round(durationSec * FORMAT_SEAM_FPS));
  const offsetFrames = Math.round(timeline.offsetSec * FORMAT_SEAM_FPS);
  const chains: string[] = [
    `[0:v]${stillChain(FORMAT_SEAM_WIDTH, FORMAT_SEAM_HEIGHT)},`
    + `zoompan=${zoomExpr(offsetFrames)}:d=${totalFrames}:s=${FORMAT_SEAM_WIDTH}x${FORMAT_SEAM_HEIGHT}`
    + `:fps=${FORMAT_SEAM_FPS},eq=brightness=-0.18:saturation=0.85,format=yuv420p[bg]`,
  ];
  for (let i = 0; i < n; i += 1) {
    // Global flash window [i*flash, (i+1)*flash) clipped to this
    // segment: zoom phase and overlay timing continue across
    // chunks instead of restarting the sequence per segment.
    const flashStartF = i * flashFrames;
    const flashEndF = (i + 1) * flashFrames;
    const overlapStartF = Math.max(flashStartF, offsetFrames);
    const overlapEndF = Math.min(flashEndF, offsetFrames + totalFrames);
    const overlapFrames = Math.max(1, overlapEndF - overlapStartF);
    const phaseFrames = Math.max(0, overlapStartF - flashStartF);
    const localStartSec = Math.max(0,
      (overlapStartF - offsetFrames) / FORMAT_SEAM_FPS);
    chains.push(
      `[${i}:v]${stillChain(FORMAT_SEAM_WIDTH, FORMAT_SEAM_HEIGHT)},`
      + `zoompan=${zoomExpr(phaseFrames)}:d=${overlapFrames}:s=450x800:fps=${FORMAT_SEAM_FPS},`
      + `split=2[p${i}a][p${i}b]`,
      `[p${i}b]unsharp=lx=5:ly=5:la=0.8[p${i}s]`,
      `[p${i}a][p${i}s]overlay=x=0:y=0,setpts='PTS+${fmt(localStartSec)}/TB',format=yuv420p[p${i}]`,
    );
  }
  let prev = 'bg';
  for (let i = 0; i < n; i += 1) {
    const start = fmt((i * flashFrames - offsetFrames) / FORMAT_SEAM_FPS);
    const end = fmt(((i + 1) * flashFrames - offsetFrames) / FORMAT_SEAM_FPS);
    const out = i === n - 1 ? 'vout' : `m${i}`;
    const tail = i === n - 1 ? ',format=yuv420p,setsar=1' : '';
    chains.push(
      `[${prev}][p${i}]overlay=x=315:y=40:enable='between(t,${start},${end})',`
      + `drawbox=x=311:y=36:w=458:h=808:color=white:t=4:enable='between(t,${start},${end})'`
      + `${tail}[${out}]`,
    );
    prev = out;
  }
  return finalize({
    format: 'pip_zoom_photo', graph: chains.join(';'), ass: null,
    inputCount: n, durationSec, licenceNote,
    disclosures: [
      `PiP zoom sequence over ${n} buyer-owned photos; flash ${fmt(flashFrames / FORMAT_SEAM_FPS)}s per photo (flash-safe floor enforced); sharpened re-overlay applied per photo; PiP window sits above the reserved caption band (y 40-840); flash order and zoom phase follow the global timeline across chunked segments (no per-segment restart).`,
      pacingDisclosure('pip_zoom_photo', pacing),
    ],
    issues, pacingPlan: pacing,
  });
}

/**
 * 2. Diegetic wall text. Input 0 is the base clip. The title travels
 * only in the returned ASS document (perspective suggested with ASS
 * rotation tags when a flat surface + reserved negative space are
 * declared; otherwise a safe-zone fallback position is used and
 * disclosed). No drawtext, no user text in the graph.
 */
export function buildDiegeticWallTextSeam(input: unknown): FormatSeamResult {
  const s = snap(input, ['negativeSpaceReserved', 'flatSurface', 'titleText',
    'durationSec', 'licenceNote', 'inputStartSec']);
  if (!s) return corruptDraft('diegetic_wall_text', []);
  const issues: DefIssue[] = [];
  const licenceNote = licenceOf(s.licenceNote, issues);
  const title = cleanText(s.titleText, 80, 'Title text', issues);
  const plan = diegeticWallTextPlan({
    negativeSpaceReserved: s.negativeSpaceReserved,
    flatSurface: s.flatSurface, titleText: s.titleText,
    fallbackSafeZoneTitle: true, licenceNote: s.licenceNote,
  });
  issues.push(...plan.issues);
  const durationSec = optDuration(s.durationSec, 3, issues);
  const onWall = s.flatSurface === true && s.negativeSpaceReserved === true;
  const titleAss = title ? escaped(title, 'Title text', issues) : '';
  const ass = titleAss ? assDocument([{
    start: 0, end: durationSec,
    tags: onWall
      ? '\\an5\\pos(540,700)\\frx8\\fry-12\\frz-2'
      : '\\an5\\pos(540,420)',
    text: titleAss,
  }], 84) : null;
  const inputStartSec = optNum(s.inputStartSec, 0, 0, 3600,
    'wall_input_start', 'Input start must be a bounded number of seconds.', issues);
  const graph = `[0:v]${normChain(FORMAT_SEAM_WIDTH, FORMAT_SEAM_HEIGHT, durationSec, inputStartSec)},`
    + 'eq=brightness=-0.05,vignette=angle=0.4[vout]';
  return finalize({
    format: 'diegetic_wall_text', graph, ass,
    inputCount: 1, durationSec, licenceNote,
    disclosures: [onWall
      ? 'Wall title placed with ASS rotation tags suggesting perspective on the declared flat surface; this is not 3D tracking — verify alignment in the approval preview.'
      : 'No flat surface / reserved negative space declared: safe-zone fallback title position used, disclosed; no wall projection claimed.'],
    issues,
  });
}

/**
 * 3. Depth transition. Inputs 0 and 1 are the outgoing/incoming
 * clips. With depthAvailable, input 0 is displaced by synthetic
 * gradient depth maps generated in-graph (geq, numeric only — not an
 * estimated scene depth map) and crossfaded to input 1; without it, a
 * disclosed plain xfade fallback runs. Transition 0.2-1.2s, strength
 * <=0.8, both enforced at render (plan only warns).
 */
export function buildDepthTransitionSeam(input: unknown): FormatSeamResult {
  const s = snap(input, ['durationSec', 'strength', 'depthAvailable',
    'holdSec', 'licenceNote']);
  if (!s) return corruptDraft('depth_transition', []);
  const issues: DefIssue[] = [];
  const licenceNote = licenceOf(s.licenceNote, issues);
  const transitionSec = optNum(s.durationSec, 0.6, 0.01, MAX_DURATION_SEC,
    'depth_duration_invalid', 'Transition duration must be a finite number of seconds.', issues);
  if (transitionSec < 0.2 || transitionSec > 1.2) {
    issues.push(fail('depth_duration',
      'Depth transition must be 0.2-1.2s (enforced at render).'));
  }
  const strength = optNum(s.strength, 0.5, -1, 2, 'depth_strength_invalid',
    'Displacement strength must be a finite number.', issues);
  if (strength < 0 || strength > 0.8) {
    issues.push(fail('depth_strength',
      'Displacement strength must be 0-0.8 to stay flash/comfort safe (enforced at render).'));
  }
  const holdSec = optNum(s.holdSec, 0.8, 0.2, 3, 'depth_hold_invalid',
    'Hold duration must be 0.2-3s.', issues);
  const plan = depthTransitionPlan({
    durationSec: transitionSec, strength,
    depthAvailable: s.depthAvailable, fallback: 'xfade',
    licenceNote: s.licenceNote,
  });
  issues.push(...plan.issues);
  const totalSec = holdSec + transitionSec + holdSec;
  const aDur = holdSec + transitionSec;
  const bDur = transitionSec + holdSec;
  const chains: string[] = [
    `[0:v]${normChain(FORMAT_SEAM_WIDTH, FORMAT_SEAM_HEIGHT, aDur)}[a]`,
    `[1:v]${normChain(FORMAT_SEAM_WIDTH, FORMAT_SEAM_HEIGHT, bDur)}[b]`,
  ];
  const useDepth = s.depthAvailable === true;
  if (useDepth) {
    const amp = fmt(Math.min(Math.max(strength, 0), 0.8) * 64);
    chains.push(
      `color=c=0x808080:s=${FORMAT_SEAM_WIDTH}x${FORMAT_SEAM_HEIGHT}:r=${FORMAT_SEAM_FPS}`
      + `:d=${fmt(aDur)},geq=lum='128+${amp}*(X/W-0.5)':cb=128:cr=128,format=gray[xmap]`,
      `color=c=0x808080:s=${FORMAT_SEAM_WIDTH}x${FORMAT_SEAM_HEIGHT}:r=${FORMAT_SEAM_FPS}`
      + `:d=${fmt(aDur)},geq=lum='128+${amp}*(Y/H-0.5)':cb=128:cr=128,format=gray[ymap]`,
      '[a][xmap][ymap]displace=edge=smear[aw]',
    );
  }
  chains.push(
    `[${useDepth ? 'aw' : 'a'}][b]xfade=transition=fade:duration=${fmt(transitionSec)}`
    + `:offset=${fmt(holdSec)},format=yuv420p,setsar=1[vout]`,
  );
  return finalize({
    format: 'depth_transition', graph: chains.join(';'), ass: null,
    inputCount: 2, durationSec: totalSec, licenceNote,
    disclosures: [useDepth
      ? 'Synthetic gradient depth maps generated in-graph (not estimated scene depth); bounded displacement, no luminance strobe.'
      : 'Depth unavailable: disclosed plain xfade fallback; no depth effect claimed.'],
    issues,
  });
}

const MANGA_LAYOUTS: Record<number, { cols: number; rows: number }> = {
  2: { cols: 1, rows: 2 }, 3: { cols: 1, rows: 3 }, 4: { cols: 2, rows: 2 },
  5: { cols: 2, rows: 3 }, 6: { cols: 2, rows: 3 },
};

/**
 * 4. Manga-panel composite. Inputs are panelCount buyer panels
 * (render cap 2-6), looped stills in order, revealed on beat windows
 * into a stroked grid. Agency mode with non-buyer-owned art blocks
 * (licence-unknown agency block); the licence note is carried
 * verbatim in disclosures and never cleared.
 */
export function buildMangaPanelSeam(input: unknown): FormatSeamResult {
  const s = snap(input, ['panelCount', 'artBuyerOwned', 'agencyMode',
    'beatSec', 'durationSec', 'licenceNote',
    'timelineOffsetSec', 'timelineDurationSec']);
  if (!s) return corruptDraft('manga_panel', []);
  const issues: DefIssue[] = [];
  const licenceNote = licenceOf(s.licenceNote, issues);
  const count = finiteIn(s.panelCount, 2, 16) && Number.isInteger(s.panelCount)
    ? s.panelCount : 0;
  if (count > 6) {
    issues.push(fail('manga_render_cap',
      'Render cap is 6 panels per composite; split larger pages.'));
  }
  if (s.agencyMode === true && s.artBuyerOwned !== true) {
    issues.push(fail('manga_agency_blocked',
      'Licence-unknown panels/art blocked in agency mode; buyer-owned art only.'));
  }
  const beatSec = optNum(s.beatSec, 0.5, 0.01, 2, 'manga_beat_invalid',
    'Beat duration must be a finite number of seconds.', issues);
  if (beatSec < MIN_FLASH_SEC) {
    issues.push(fail('manga_flash_rate',
      `Panel reveals under ${MIN_FLASH_SEC}s exceed ~3 flashes/sec (flash-safety, enforced at render).`));
  }
  const plan = mangaPanelPlan({
    panelCount: s.panelCount, artBuyerOwned: s.artBuyerOwned,
    agencyMode: s.agencyMode, beatSynced: true, licenceNote: s.licenceNote,
  });
  issues.push(...plan.issues);
  const n = Math.min(Math.max(count, 2), 6);
  const durationSec = optDuration(s.durationSec, n * beatSec + 1, issues);
  const timeline = timelineOf(s, durationSec, issues);
  if (timeline.totalSec < n * beatSec - 0.001) {
    issues.push(fail('manga_duration_short',
      'Global timeline must cover every panel reveal beat.'));
  }
  const pacing = planFormatBeatPacing({
    count: n, requestedBeatSec: beatSec, totalSec: timeline.totalSec });
  const effectiveBeatSec = pacing.effectiveBeatSec;
  const { cols, rows } = MANGA_LAYOUTS[n];
  const cellW = Math.floor(FORMAT_SEAM_WIDTH / cols);
  const cellH = Math.floor(FORMAT_SEAM_HEIGHT / rows);
  const chains: string[] = [
    `color=c=black:s=${FORMAT_SEAM_WIDTH}x${FORMAT_SEAM_HEIGHT}:r=${FORMAT_SEAM_FPS}`
    + `:d=${fmt(durationSec)},format=yuv420p,setsar=1[bg]`,
  ];
  for (let i = 0; i < n; i += 1) {
    chains.push(
      `[${i}:v]${normChain(cellW - 16, cellH - 16, durationSec)},`
      + `pad=w=${cellW}:h=${cellH}:x=8:y=8:color=white,`
      + `drawbox=x=0:y=0:w=${cellW}:h=${cellH}:color=black:t=6,format=yuv420p[p${i}]`,
    );
  }
  let prev = 'bg';
  for (let i = 0; i < n; i += 1) {
    const x = (i % cols) * cellW;
    const y = Math.floor(i / cols) * cellH;
    const out = i === n - 1 ? 'vout' : `m${i}`;
    const tail = i === n - 1 ? ',format=yuv420p,setsar=1' : '';
    // Reveal beat on the global timeline: panels revealed in an
    // earlier chunk stay visible from this segment's first frame;
    // later panels reveal at their global beat (no restart).
    chains.push(
      `[${prev}][p${i}]overlay=x=${x}:y=${y}:enable='gte(t+${fmt(timeline.offsetSec)},${fmt(pacing.beatStartsSec[i])})'${tail}[${out}]`,
    );
    prev = out;
  }
  return finalize({
    format: 'manga_panel', graph: chains.join(';'), ass: null,
    inputCount: n, durationSec, licenceNote,
    disclosures: [
      `Manga composite of ${n} panels revealed every ${fmt(effectiveBeatSec)}s on the global timeline (chunked segments do not restart reveals) with stroke borders; `
      + (s.artBuyerOwned === true
        ? 'art declared buyer-owned.'
        : 'art not declared buyer-owned; licence unknown and not cleared.'),
      pacingDisclosure('manga_panel', pacing),
    ],
    issues, pacingPlan: pacing,
  });
}

const RELIGHT_CHAINS: Record<string, {
  grade: string; glow0: string; glow1: string; alpha: number; note: string;
}> = {
  golden_hour: {
    grade: 'eq=brightness=0.04:contrast=1.05:saturation=1.15,'
      + 'colorbalance=rs=0.12:gs=0.04:bs=-0.1:rm=0.08:bm=-0.06,vignette=angle=0.35',
    glow0: '0xFFAA33', glow1: '0x331100', alpha: 38,
    note: 'warm gradient glow from top-left',
  },
  rembrandt: {
    grade: 'eq=brightness=-0.03:contrast=1.12:saturation=0.95,'
      + 'colorbalance=rs=0.06:bs=-0.04,vignette=angle=0.65',
    glow0: '0xFFE0B3', glow1: '0x000000', alpha: 30,
    note: 'single soft key-light gradient with deep vignette',
  },
  venetian_blind: {
    grade: 'eq=contrast=1.08:saturation=1.02,vignette=angle=0.45',
    glow0: '0xFFFFFF', glow1: '0x222222', alpha: 34,
    note: 'linear light gradient suggesting blind light (not a striped gobo)',
  },
  window_soft: {
    grade: 'eq=brightness=0.05:contrast=0.98:saturation=1.02,'
      + 'colorbalance=bs=0.03,vignette=angle=0.25',
    glow0: '0xDDEEFF', glow1: '0x334455', alpha: 30,
    note: 'cool soft window gradient',
  },
  neon_practical: {
    grade: 'eq=contrast=1.08:saturation=1.25,'
      + 'colorbalance=rs=0.08:bs=0.12:rm=-0.04:bm=0.1,vignette=angle=0.5',
    glow0: '0xFF33AA', glow1: '0x2233FF', alpha: 42,
    note: 'pink-to-blue practical-light gradient',
  },
};

/**
 * 5. Relight pass. Input 0 is the base clip. Named styles only, as
 * bounded eq/colorbalance/vignette + gradients-overlay chains; no
 * face-altering filters. Identity alteration blocks (plan fail);
 * disclosure is required at render (disclosed must be true, stricter
 * than the plan warning) and human approval is always required.
 */
export function buildRelightSeam(input: unknown): FormatSeamResult {
  const s = snap(input, ['style', 'disclosed', 'comparePlainGrade',
    'identityAlteration', 'durationSec', 'licenceNote', 'inputStartSec']);
  if (!s) return corruptDraft('relight_pass', []);
  const issues: DefIssue[] = [];
  const licenceNote = licenceOf(s.licenceNote, issues);
  if (typeof s.style === 'string' && INJECTION_RE.test(s.style)) {
    issues.push(fail('format_seam_text_withheld',
      'Style withheld — sensitive/guarantee/injection or corrupt text is never echoed or burned; rewrite it.'));
  }
  if (s.identityAlteration === true) {
    issues.push(fail('relight_identity',
      'Relighting must never alter identity/face structure.'));
  }
  if (s.disclosed !== true) {
    issues.push(fail('relight_undisclosed',
      'AI relighting must be disclosed before render (enforced at render, stricter than the plan warning).'));
  }
  const plan = relightPassPlan({
    style: s.style, disclosed: s.disclosed,
    comparePlainGrade: s.comparePlainGrade,
    identityAlteration: s.identityAlteration, licenceNote: s.licenceNote,
  });
  issues.push(...plan.issues);
  const durationSec = optDuration(s.durationSec, 3, issues);
  const style = typeof s.style === 'string' && s.style in RELIGHT_CHAINS
    ? s.style : 'window_soft';
  const chain = RELIGHT_CHAINS[style];
  const graph = [
    `[0:v]${normChain(FORMAT_SEAM_WIDTH, FORMAT_SEAM_HEIGHT, durationSec, optNum(s.inputStartSec, 0, 0, 3600, 'relight_input_start', 'Input start must be a bounded number of seconds.', issues))},${chain.grade}[base]`,
    `gradients=s=${FORMAT_SEAM_WIDTH}x${FORMAT_SEAM_HEIGHT}:r=${FORMAT_SEAM_FPS}`
    + `:d=${fmt(durationSec)}:c0=${chain.glow0}:c1=${chain.glow1}`
    + ':x0=0:y0=0:x1=1080:y1=1920:nb_colors=2,format=yuva420p,'
    + `geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='${chain.alpha}'[glow]`,
    '[base][glow]overlay=x=0:y=0,format=yuv420p,setsar=1[vout]',
  ].join(';');
  return finalize({
    format: 'relight_pass', graph, ass: null,
    inputCount: 1, durationSec, licenceNote,
    disclosures: [
      `Relight style ${style} (${chain.note}); grade + gradient overlay only, no face-altering filters; disclosed to the approver, human approval required.`,
    ],
    issues,
  });
}

/**
 * 6. Sorted bar reveal. No media input: bars are drawbox geometry on
 * an in-graph color source, revealed ascending on stepped enable
 * windows, benchmark highlighted. Labels, values, source and date are
 * caller data only, burned via the returned ASS document (source +
 * date required; unsourced bars block). Negative values are drawn by
 * magnitude in red with the signed value labelled, disclosed.
 */
export function buildSortedBarSeam(input: unknown): FormatSeamResult {
  const s = snap(input, ['rows', 'benchmarkLabel', 'sourceLabel',
    'sourceDate', 'chartTitle', 'durationSec', 'licenceNote',
    'timelineOffsetSec', 'timelineDurationSec']);
  if (!s) return corruptDraft('sorted_bar_reveal', []);
  const issues: DefIssue[] = [];
  const licenceNote = licenceOf(s.licenceNote, issues);
  const rowsRaw = snapArray(s.rows, 12);
  const rows: Array<{ label: string; value: number }> = [];
  for (const raw of rowsRaw ?? []) {
    const r = snap(raw, ['label', 'value']);
    const label = cleanText(r?.label, 60, 'Bar label', issues);
    if (!r || !label || !finiteIn(r.value, -1e12, 1e12)) {
      issues.push(fail('format_seam_corrupt_input',
        'Bar row corrupt/unbounded — read unmeasured, fail closed.'));
      continue;
    }
    rows.push({ label, value: r.value });
  }
  if (rows.length > 8) {
    issues.push(fail('bars_render_cap',
      'Render cap is 8 bars per reveal; split longer rankings.'));
  }
  const benchmark = cleanText(s.benchmarkLabel, 60, 'Benchmark label', issues);
  const sourceLabel = cleanText(s.sourceLabel, 120, 'Source label', issues);
  const sourceDate = cleanText(s.sourceDate, 40, 'Source date', issues);
  const chartTitle = cleanText(s.chartTitle, 80, 'Chart title', issues);
  if (!sourceLabel || !sourceDate) {
    issues.push(fail('bars_no_source',
      'Burn source + date into the chart; unsourced bars block.'));
  }
  const plan = sortedBarRevealPlan({
    rows, benchmarkLabel: s.benchmarkLabel,
    sourceLabel: s.sourceLabel, sourceDate: s.sourceDate,
    licenceNote: s.licenceNote,
  });
  issues.push(...plan.issues);
  const sorted = [...rows].sort((a, b) => a.value - b.value).slice(0, 8);
  const n = Math.max(sorted.length, 2);
  const durationSec = optDuration(
    s.durationSec, Math.max(3, n * 0.5 + 1), issues);
  const timeline = timelineOf(s, durationSec, issues);
  // Reveal steps divide the GLOBAL window, so a chunked reveal
  // continues across segments instead of restarting per segment.
  const pacing = planFormatBeatPacing({
    count: n, requestedBeatSec: timeline.totalSec / (n + 1),
    totalSec: timeline.totalSec, bars: true });
  const stepSec = pacing.effectiveBeatSec;
  if (stepSec < MIN_FLASH_SEC) {
    issues.push(fail('bars_flash_rate',
      `Bar reveals under ${MIN_FLASH_SEC}s apart exceed ~3 flashes/sec; lengthen the clip.`));
  }
  const maxAbs = Math.max(0, ...sorted.map((r) => Math.abs(r.value)));
  // Caption-safe chart geometry (15 Dec 2026): the whole chart —
  // title, labels, bars, source — lives above the reserved spoken-
  // caption band (y 880..1280 on 1080x1920; caption centre 1020,
  // subtitle centre 1194). The old 420..1620 layout put a bar label
  // on the subtitle line. Rows compress + font shrinks with count.
  const chartTop = 360;
  const chartBottom = 820;
  const rowH = Math.floor((chartBottom - chartTop) / n);
  const labelFont = n <= 4 ? 44 : n <= 6 ? 36 : 30;
  const barH = Math.max(16, Math.min(64, rowH - labelFont - 14));
  const disclosures: string[] = [
    'Bars reveal ascending from caller-supplied rows only; figures are caller data, not sourced by this seam.',
    'Chart, labels and source sit above the reserved caption band (y 880-1280) so they never collide with spoken captions.',
    'Bar reveal steps follow the global timeline across chunked segments (no per-segment restart).',
    pacingDisclosure('sorted_bar_reveal', pacing),
  ];
  if (sorted.some((r) => r.value < 0)) {
    disclosures.push(
      'Negative values drawn by magnitude in red with signed values labelled (no diverging axis).');
  }
  if (maxAbs === 0 && sorted.length > 0) {
    disclosures.push('All values are zero; bars drawn at minimum width.');
  }
  if (benchmark && !sorted.some((r) => r.label === benchmark)) {
    disclosures.push('Benchmark label is not one of the rows; nothing highlighted.');
  } else if (!benchmark) {
    disclosures.push('No benchmark supplied; nothing highlighted.');
  }
  const drawboxes = sorted.map((r, i) => {
    const w = maxAbs > 0
      ? Math.max(8, Math.round((Math.abs(r.value) / maxAbs) * 760)) : 8;
    const y = chartTop + i * rowH + labelFont + 8;
    const color = benchmark && r.label === benchmark
      ? '0xFFCC33' : r.value < 0 ? '0xCC4444' : '0x33AAFF';
    return `drawbox=x=120:y=${y}:w=${w}:h=${barH}:color=${color}:t=fill`
      + `:enable='gte(t+${fmt(timeline.offsetSec)},${fmt(i * stepSec)})'`;
  });
  const graph = `color=c=0x111111:s=${FORMAT_SEAM_WIDTH}x${FORMAT_SEAM_HEIGHT}`
    + `:r=${FORMAT_SEAM_FPS}:d=${fmt(durationSec)}`
    + (drawboxes.length ? `,${drawboxes.join(',')}` : '')
    + ',format=yuv420p,setsar=1[vout]';
  const events: AssEvent[] = [];
  if (chartTitle) {
    const t = escaped(chartTitle, 'Chart title', issues);
    if (t) events.push({ start: 0, end: durationSec, tags: '\\an7\\pos(120,220)', text: t });
  }
  sorted.forEach((r, i) => {
    const y = chartTop + i * rowH;
    // Label event clipped to this segment on the global timeline:
    // already-revealed labels show from the segment start, future
    // labels wait for their global step (splice shifts by offset).
    const localStart = i * stepSec - timeline.offsetSec;
    if (localStart >= durationSec) return;
    const text = escaped(`${r.label} ${String(r.value)}`, 'Bar label', issues);
    if (text) {
      events.push({
        start: Math.max(0, localStart), end: durationSec,
        tags: `\\an7\\pos(120,${y})`, text,
      });
    }
  });
  if (sourceLabel && sourceDate) {
    const text = escaped(`Source: ${sourceLabel} (${sourceDate})`,
      'Source label', issues);
    if (text) {
      events.push({
        start: 0, end: durationSec, tags: '\\an7\\pos(120,824)', text,
      });
    }
  }
  return finalize({
    format: 'sorted_bar_reveal', graph,
    ass: events.length ? assDocument(events, labelFont) : null,
    inputCount: 0, durationSec, licenceNote, disclosures, issues,
    pacingPlan: pacing,
  });
}

// --- Whole-graph allowlist self-check -------------------------------------

const ALLOWED_FILTERS = new Set([
  'scale', 'crop', 'pad', 'overlay', 'zoompan', 'xfade', 'displace',
  'drawbox', 'eq', 'colorbalance', 'vignette', 'unsharp', 'format',
  'setsar', 'fps', 'trim', 'setpts', 'split', 'geq', 'gradients', 'color',
]);
const BANNED_GRAPH_RE = /movie|drawtext|sendcmd|subtitles|lut|ass=|file:/i;
const NUM_RE = /^-?\d+(?:\.\d+)?$/;
const SIZE_RE = /^(\d+)x(\d+)$/;
const COLOR_RE = /^(?:0x[0-9a-fA-F]{6}(?:@\d+(?:\.\d+)?)?|black|white|red|green|blue)$/;
const LABEL_RE = /^\[(?:(\d+):v|([a-z][a-z0-9_]*))\]$/;
const EXPR_IDENTIFIERS = new Set([
  't', 'zoom', 'on', 'iw', 'ih', 'ow', 'oh', 'X', 'Y', 'W', 'H', 'T',
  'min', 'max', 'between', 'gte', 'lte', 'lum', 'cb', 'cr', 'PTS', 'TB',
]);
/** Per-filter argument keys; positional args only where listed. */
const FILTER_KEYS: Record<string, { keys: Set<string>; positional: boolean }> = {
  scale: { keys: new Set(['w', 'h', 'force_original_aspect_ratio']), positional: false },
  crop: { keys: new Set(['w', 'h', 'x', 'y']), positional: false },
  pad: { keys: new Set(['w', 'h', 'x', 'y', 'color']), positional: false },
  overlay: { keys: new Set(['x', 'y', 'enable']), positional: false },
  zoompan: { keys: new Set(['z', 'x', 'y', 'd', 's', 'fps']), positional: false },
  xfade: { keys: new Set(['transition', 'duration', 'offset']), positional: false },
  displace: { keys: new Set(['edge']), positional: false },
  drawbox: { keys: new Set(['x', 'y', 'w', 'h', 'color', 't', 'enable']), positional: false },
  eq: { keys: new Set(['brightness', 'contrast', 'saturation']), positional: false },
  colorbalance: {
    keys: new Set(['rs', 'gs', 'bs', 'rm', 'gm', 'bm', 'rh', 'gh', 'bh']),
    positional: false,
  },
  vignette: { keys: new Set(['angle']), positional: false },
  unsharp: { keys: new Set(['lx', 'ly', 'la', 'cx', 'cy', 'ca']), positional: false },
  format: { keys: new Set(), positional: true },
  setsar: { keys: new Set(), positional: true },
  fps: { keys: new Set(), positional: true },
  trim: { keys: new Set(['start', 'end', 'end_frame']), positional: false },
  setpts: { keys: new Set(), positional: true },
  split: { keys: new Set(), positional: true },
  geq: { keys: new Set(['lum', 'cb', 'cr', 'a']), positional: false },
  gradients: {
    keys: new Set(['s', 'r', 'd', 'c0', 'c1', 'x0', 'y0', 'x1', 'y1', 'nb_colors']),
    positional: false,
  },
  color: { keys: new Set(['c', 's', 'r', 'd']), positional: false },
};
const ENUM_VALUES: Record<string, Set<string>> = {
  force_original_aspect_ratio: new Set(['increase', 'decrease']),
  transition: new Set(['fade']),
  edge: new Set(['smear', 'wrap', 'mirror', 'blank']),
};
const NUM_RANGES: Record<string, [number, number]> = {
  w: [8, 1920], h: [8, 1920], x: [-1920, 1920], y: [-1920, 1920],
  x0: [0, 1920], y0: [0, 1920], x1: [0, 1920], y1: [0, 1920],
  duration: [0, MAX_DURATION_SEC], offset: [0, MAX_DURATION_SEC],
  // trim start/end widened for chunk offsets into long inputs;
  // segment duration itself stays capped by optDuration (<=30s).
  start: [0, 3600], end: [0, 3600],
  end_frame: [1, 10], r: [1, 60], fps: [1, 60], nb_colors: [2, 4],
  brightness: [-0.5, 0.5], contrast: [0.5, 1.5], saturation: [0, 2],
  rs: [-1, 1], gs: [-1, 1], bs: [-1, 1], rm: [-1, 1], gm: [-1, 1],
  bm: [-1, 1], rh: [-1, 1], gh: [-1, 1], bh: [-1, 1],
  angle: [0, 1.6], lx: [1, 13], ly: [1, 13], cx: [1, 13], cy: [1, 13],
  la: [-2, 2], ca: [-2, 2], cb: [0, 255], cr: [0, 255],
};

function splitOutsideQuotes(text: string, sep: string): string[] | null {
  const parts: string[] = [];
  let cur = '';
  let inQuote = false;
  for (const ch of text) {
    if (ch === "'") inQuote = !inQuote;
    if (ch === sep && !inQuote) { parts.push(cur); cur = ''; } else cur += ch;
  }
  if (inQuote) return null;
  parts.push(cur);
  return parts;
}
function validExpr(raw: string): boolean {
  // raw includes the surrounding single quotes.
  if (raw.length < 3 || raw.length > 140
    || !raw.startsWith("'") || !raw.endsWith("'")) return false;
  const body = raw.slice(1, -1);
  if (!/^[0-9A-Za-z_+\-*/().,<>=\s]+$/.test(body)) return false;
  const idents = body.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
  return idents.every((id) => EXPR_IDENTIFIERS.has(id));
}
function validArgValue(filter: string, key: string, value: string): boolean {
  if (key === 'enable' || (filter === 'zoompan' && ['z', 'x', 'y'].includes(key))
    || (filter === 'geq' && ['lum', 'a'].includes(key))) {
    return validExpr(value);
  }
  if (filter === 'geq' && (key === 'cb' || key === 'cr')) {
    return validExpr(value)
      || (NUM_RE.test(value) && finiteIn(Number(value), 0, 255));
  }
  if (key === 's') {
    const m = SIZE_RE.exec(value);
    return !!m && finiteIn(Number(m[1]), 16, 1920)
      && finiteIn(Number(m[2]), 16, 1920);
  }
  if (key === 'c' || key === 'c0' || key === 'c1' || key === 'color') {
    return COLOR_RE.test(value);
  }
  if (key === 't') {
    return value === 'fill'
      || (NUM_RE.test(value) && finiteIn(Number(value), 1, 32));
  }
  if (key === 'd') {
    // zoompan d is a frame count; color/gradients d is seconds.
    return NUM_RE.test(value) && (filter === 'zoompan'
      ? finiteIn(Number(value), 1, 900) && Number.isInteger(Number(value))
      : finiteIn(Number(value), 0.01, MAX_DURATION_SEC));
  }
  if (ENUM_VALUES[key]) return ENUM_VALUES[key].has(value);
  const range = NUM_RANGES[key];
  return !!range && NUM_RE.test(value)
    && finiteIn(Number(value), range[0], range[1]);
}
function validPositional(filter: string, value: string): boolean {
  switch (filter) {
    case 'format': return ['yuv420p', 'yuva420p', 'gray'].includes(value);
    case 'setsar': return value === '1';
    case 'fps': return NUM_RE.test(value) && finiteIn(Number(value), 1, 60);
    case 'split':
      return NUM_RE.test(value) && finiteIn(Number(value), 2, 4)
        && Number.isInteger(Number(value));
    case 'setpts':
      return value === 'PTS-STARTPTS'
        || /^'PTS\+\d+(?:\.\d+)?\/TB'$/.test(value);
    default: return false;
  }
}

/**
 * Whole-graph allowlist check: only builder-vocabulary filters with
 * numeric/enum/bounded-expression args, well-formed labels, exactly
 * one final [vout]. Rejects movie=/drawtext/sendcmd/subtitles/lut,
 * file paths, quotes/backslashes/whitespace outside quoted
 * expressions, and comma-chained injections. Never echoes the graph.
 */
export function verifyFormatSeamGraph(graph: unknown): {
  ok: boolean; issues: DefIssue[];
} {
  const issues: DefIssue[] = [];
  const reject = (message: string) => {
    issues.push(fail('format_seam_graph_rejected', message));
    return { ok: false, issues };
  };
  if (typeof graph !== 'string' || graph.length === 0 || graph.length > 20000) {
    return reject('Graph missing or unbounded.');
  }
  if (BANNED_GRAPH_RE.test(graph)) {
    return reject('Graph carries a banned filter or file reference.');
  }
  // Outside quoted expressions: no whitespace, quotes, backslash,
  // slash (paths/division), or shell-ish characters.
  let inQuote = false;
  for (const ch of graph) {
    if (ch === "'") { inQuote = !inQuote; continue; }
    if (inQuote) continue;
    if (!/[A-Za-z0-9_=:,;.[\]@+\-]/.test(ch)) {
      return reject('Graph carries a character outside the builder vocabulary.');
    }
  }
  if (inQuote) return reject('Graph has an unbalanced quote.');
  const chains = splitOutsideQuotes(graph, ';');
  if (!chains || chains.length === 0 || chains.length > 100) {
    return reject('Graph chain count out of bounds.');
  }
  const defined = new Set<string>();
  let filterCount = 0;
  for (let ci = 0; ci < chains.length; ci += 1) {
    let rest = chains[ci];
    const inputs: string[] = [];
    while (rest.startsWith('[')) {
      const close = rest.indexOf(']');
      if (close < 0) return reject('Graph label is malformed.');
      inputs.push(rest.slice(0, close + 1));
      rest = rest.slice(close + 1);
    }
    const outputs: string[] = [];
    while (rest.endsWith(']')) {
      const open = rest.lastIndexOf('[');
      if (open < 0) return reject('Graph label is malformed.');
      outputs.unshift(rest.slice(open));
      rest = rest.slice(0, open);
    }
    if (outputs.length === 0) return reject('Graph chain has no output label.');
    for (const label of inputs) {
      const m = LABEL_RE.exec(label);
      if (!m) return reject('Graph input label is malformed.');
      if (m[1] !== undefined) {
        if (Number(m[1]) > 7) return reject('Graph input index out of bounds.');
      } else if (!defined.has(m[2])) {
        return reject('Graph references an undefined label.');
      }
    }
    const filters = splitOutsideQuotes(rest, ',');
    if (!filters || filters.some((f) => !f)) {
      return reject('Graph filter chain is malformed.');
    }
    for (const f of filters) {
      filterCount += 1;
      if (filterCount > 200) return reject('Graph filter count out of bounds.');
      const eqAt = f.indexOf('=');
      const name = eqAt < 0 ? f : f.slice(0, eqAt);
      const argText = eqAt < 0 ? '' : f.slice(eqAt + 1);
      if (!ALLOWED_FILTERS.has(name)) {
        return reject('Graph carries a filter outside the builder vocabulary.');
      }
      const spec = FILTER_KEYS[name];
      const args = argText === '' ? [] : splitOutsideQuotes(argText, ':');
      if (!args || args.some((a) => !a)) {
        return reject('Graph filter arguments are malformed.');
      }
      const seenKeys = new Set<string>();
      for (const arg of args) {
        const kv = /^([a-z][a-z0-9_]*)=(.+)$/.exec(arg);
        if (kv && !spec.positional) {
          const [, key, value] = kv;
          if (!spec.keys.has(key) || seenKeys.has(key)
            || !validArgValue(name, key, value)) {
            return reject('Graph filter argument outside the builder vocabulary.');
          }
          seenKeys.add(key);
        } else if (!spec.positional || !validPositional(name, arg)) {
          return reject('Graph filter argument outside the builder vocabulary.');
        }
      }
    }
    for (const label of outputs) {
      const m = LABEL_RE.exec(label);
      if (!m || m[2] === undefined) return reject('Graph output label is malformed.');
      if (defined.has(m[2])) return reject('Graph redefines a label.');
      defined.add(m[2]);
    }
    const isLast = ci === chains.length - 1;
    if (isLast && (outputs.length !== 1 || outputs[0] !== '[vout]')) {
      return reject('Graph must end in the single output label [vout].');
    }
    if (!isLast && outputs.includes('[vout]')) {
      return reject('Graph [vout] must be the final output only.');
    }
  }
  if (!defined.has('vout')) return reject('Graph has no [vout] output.');
  return { ok: true, issues };
}
