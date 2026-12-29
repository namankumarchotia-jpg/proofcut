/**
 * Batch 31B — night-luminance frame extraction (server half).
 *
 * Executes the frame_extract items from src/lib/nightSampler's plan
 * against local asset files with ffmpeg (execFile arg array, no
 * shell), downscaling each source frame to a small RGB grid that
 * framePixelSampling.pixelGridFromRgbBytes turns into luminance.
 * Zero provider quota: local ffmpeg over files already on disk;
 * no network, no model call. The caller discloses that.
 *
 * Fail-closed: missing file, missing ffmpeg, timeout, short decode
 * or an oversized/undersized byte stream yields an error result for
 * that scene, which assembly reads as unmeasured — never an assumed
 * dark/bright value, never a pass. Per-scene and total time caps
 * keep generation bounded; scenes past the total cap are named
 * unmeasured rather than silently skipped.
 *
 * Batch 81 owner fix (batch80 hunt #4): exec throw text echoed
 * guarantee/phone/Bearer detail verbatim, seekSec 1e12 and a
 * measuredAt in 2999 were stamped through, totalCapMs Infinity
 * disabled the cap, 2000 scenes yielded 2000 samples, and
 * fileExists/getter inputs threw instead of reading unmeasured.
 * Now: exec errors are screened to a generic reason (detail
 * withheld), seek is finite and bounded, a future/invalid
 * measuredAt is rejected to provenance-unrecorded with the
 * rejection disclosed (every scene unmeasured), the total cap
 * clamps into 250–15000ms with any clamp disclosed, scene input
 * is bounded to NIGHT_SAMPLER_MAX_SCENES carried samples with
 * the excess disclosed and the run unmeasured, and every params
 * field is read once inside a guard so getters fail closed.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import {
  assembleCompositeNightSamples,
  assembleNightSamples,
  planCompositeNightSampling,
  planNightSampling,
  NIGHT_SAMPLER_MAX_SCENES,
  type CompositeNightRecord,
  type CompositeNightResult,
  type CompositeNightScene,
  type NightFrameResult,
  type NightSamplerAsset,
  type NightSamplerResult,
  type NightSamplerScene,
} from '../src/lib/nightSampler';
import type { SceneLuminanceSample } from '../src/lib/nightLuminance';
import { pixelGridFromRgbBytes } from '../src/lib/framePixelSampling';
import { captionHasSensitivePattern } from '../src/lib/captionRules';
import { hasUnsafeClaimText } from '../src/lib/proofCard';

/** Downscaled grid: enough pixels for mean/p95, tiny decode cost. */
export const NIGHT_FRAME_GRID_W = 54;
export const NIGHT_FRAME_GRID_H = 96;
export const NIGHT_FRAME_TIMEOUT_MS = 2_500;
export const NIGHT_SAMPLER_TOTAL_CAP_MS = 15_000;
/** Batch 81 bounds: seek inside a day-long asset at most; the
 * total cap can neither vanish (NaN) nor disable itself
 * (Infinity); a measuredAt further than this ahead of the real
 * clock is a forged clock, not clock skew. */
export const MAX_NIGHT_SEEK_SEC = 86_400;
export const MIN_NIGHT_TOTAL_CAP_MS = 250;
export const MAX_NIGHT_TOTAL_CAP_MS = NIGHT_SAMPLER_TOTAL_CAP_MS;
const CLOCK_SKEW_MS = 5 * 60_000;
const ISO_TIME81 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const SPELLED81 = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const CONTROL81 = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/u;
const isRec81 = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
/** Guarantee/clearance/phone (any digit script or spelled)/
 * Bearer/secret text may never ride a provenance label. */
const unsafeNightText = (v: string): boolean =>
  captionHasSensitivePattern(v) || hasUnsafeClaimText(v)
  || SPELLED81.test(v) || CONTROL81.test(v)
  || /guarante|guar[a4]nte|clearance|rights[- ]cleared|\bbearer\b|\b(api[_-]?key|password|secret)\b/i.test(v);
const cleanPath81 = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= 4096
  && !CONTROL81.test(v);

/** Total cap clamped into [250, 15000]ms; any adjustment (incl.
 * Infinity/NaN/non-number) is disclosed, never silent. */
function boundedTotalCapMs(raw: unknown, notes: string[]): number {
  if (raw === undefined) return NIGHT_SAMPLER_TOTAL_CAP_MS;
  if (typeof raw !== 'number' || Number.isNaN(raw)) {
    notes.push(
      `totalCapMs corrupt — clamped to ${MIN_NIGHT_TOTAL_CAP_MS}ms `
      + '(bounded 250–15000ms; supplied value withheld), scenes past it unmeasured.',
    );
    return MIN_NIGHT_TOTAL_CAP_MS;
  }
  const cap = Math.min(MAX_NIGHT_TOTAL_CAP_MS,
    Math.max(MIN_NIGHT_TOTAL_CAP_MS, raw));
  if (cap !== raw) {
    notes.push(
      `totalCapMs clamped to ${cap}ms (bounded 250–15000ms; `
      + 'supplied value withheld), scenes past it unmeasured.',
    );
  }
  return cap;
}

/**
 * measuredAt gate: a valid ISO stamp not forged into the future
 * passes verbatim; anything else (2999, invalid, pre-2000) is
 * rejected to 'unrecorded' — assembly then reads every scene
 * unmeasured — with the rejection disclosed. Absent = now.
 */
function gatedMeasuredAt(raw: unknown, notes: string[]): string {
  if (raw === undefined) return new Date().toISOString();
  const t = typeof raw === 'string' && ISO_TIME81.test(raw)
    ? Date.parse(raw) : Number.NaN;
  if (Number.isFinite(t) && t >= Date.UTC(2000, 0, 1)
    && t <= Date.now() + CLOCK_SKEW_MS) {
    return raw as string;
  }
  notes.push(
    'measuredAt was invalid or forged into the future — rejected, '
    + 'provenance unrecorded and every scene unmeasured rather than '
    + 'stamping a corrupt date (supplied value withheld).',
  );
  return 'unrecorded';
}

/** Elapsed-ms reader over an injectable clock; a corrupt/throwing
 * clock reads null, which callers treat as cap-exhausted
 * (unmeasured), never as NaN-compared-away unbounded time. */
function elapsedReader(
  nowMs: unknown,
): () => number | null {
  const read = (): number | null => {
    try {
      const t = nowMs === undefined ? Date.now()
        : typeof nowMs === 'function' ? (nowMs as () => number)() : Number.NaN;
      return typeof t === 'number' && Number.isFinite(t) ? t : null;
    } catch {
      return null;
    }
  };
  const started = read();
  return () => {
    const t = read();
    if (started === null || t === null) return null;
    return Math.max(0, t - started);
  };
}

const appendNotes = (
  result: { disclosure: string; record: { disclosure: string } },
  notes: string[],
): void => {
  if (!notes.length) return;
  const suffix = ` ${notes.join(' ')}`;
  result.disclosure += suffix;
  result.record.disclosure += suffix;
};

export type NightFrameExec = (
  file: string,
  args: string[],
  opts: { timeout: number; maxBuffer: number },
) => Buffer;

const defaultExec: NightFrameExec = (file, args, opts) =>
  execFileSync(file, args, {
    timeout: opts.timeout,
    maxBuffer: opts.maxBuffer,
    stdio: ['ignore', 'pipe', 'pipe'],
  }) as Buffer;

/**
 * Extract one frame as an RGB24 grid. Returns an error string
 * instead of throwing so one bad asset cannot kill generation.
 * Batch 81: params are read once inside the guard (getters fail
 * closed), seek/timeout are bounded, the provenance label is
 * screened, and exec failure detail is withheld whole.
 */
export function extractNightFrameGrid(params: {
  filePath: string;
  seekSec: number;
  timeoutMs?: number;
  ffmpegPath?: string;
  exec?: NightFrameExec;
  fileExists?: (p: string) => boolean;
  /** 'source frame' (batch 31) vs 'rendered-composite frame' (batch 32). */
  provenanceLabel?: string;
}): NightFrameResult {
  try {
    if (!isRec81(params)) {
      return { error: 'frame extraction params corrupt — frame unmeasured' };
    }
    const filePath = params.filePath;
    const seekSec = params.seekSec;
    const timeoutMs = params.timeoutMs;
    const ffmpegPath = params.ffmpegPath;
    const exec = params.exec;
    const fileExists = params.fileExists;
    const provenanceLabel = params.provenanceLabel;
    if (!cleanPath81(filePath)) {
      return { error: 'asset file path corrupt — frame unmeasured' };
    }
    if (typeof seekSec !== 'number' || !Number.isFinite(seekSec)
      || seekSec < 0 || seekSec > MAX_NIGHT_SEEK_SEC) {
      return {
        error: 'frame seek corrupt or out of bounds — frame unmeasured '
          + '(seek withheld, not clamped to a guessed time)',
      };
    }
    const seek = seekSec;
    let timeout = NIGHT_FRAME_TIMEOUT_MS;
    if (timeoutMs !== undefined) {
      if (typeof timeoutMs !== 'number' || Number.isNaN(timeoutMs)
        || timeoutMs <= 0) {
        return { error: 'frame timeout corrupt — frame unmeasured' };
      }
      timeout = Math.max(250, Math.min(NIGHT_FRAME_TIMEOUT_MS, timeoutMs));
    }
    if (ffmpegPath !== undefined && !cleanPath81(ffmpegPath)) {
      return { error: 'ffmpeg path corrupt — frame unmeasured' };
    }
    const label = provenanceLabel === undefined
      ? 'source frame' : provenanceLabel;
    if (typeof label !== 'string' || label.trim().length === 0
      || label.length > 120 || unsafeNightText(label)) {
      return { error: 'frame provenance label corrupt — frame unmeasured' };
    }
    if (fileExists !== undefined && typeof fileExists !== 'function') {
      return { error: 'asset file check corrupt — frame unmeasured' };
    }
    let exists: boolean;
    try {
      exists = Boolean((fileExists ?? ((p: string) => fs.existsSync(p)))(filePath));
    } catch {
      return { error: 'asset file check failed — frame unmeasured' };
    }
    if (!exists) return { error: 'asset file not on disk' };
    if (exec !== undefined && typeof exec !== 'function') {
      return { error: 'frame exec corrupt — frame unmeasured' };
    }
    const args = [
      '-v', 'error',
      ...(seek > 0 ? ['-ss', String(seek)] : []),
      '-i', filePath,
      '-frames:v', '1',
      '-vf', `scale=${NIGHT_FRAME_GRID_W}:${NIGHT_FRAME_GRID_H}`,
      '-f', 'rawvideo',
      '-pix_fmt', 'rgb24',
      'pipe:1',
    ];
    const expected = NIGHT_FRAME_GRID_W * NIGHT_FRAME_GRID_H * 3;
    let bytes: Buffer;
    try {
      bytes = (exec ?? defaultExec)(ffmpegPath ?? 'ffmpeg', args, {
        timeout,
        maxBuffer: expected * 2,
      });
    } catch (err) {
      // Batch 81: failure detail is withheld whole — an exec
      // throw may carry guarantee/phone/Bearer text. Only the
      // measured shape (missing ffmpeg / killed) is disclosed.
      let code: unknown;
      let killed: unknown;
      try {
        code = (err as { code?: unknown })?.code;
        killed = (err as { killed?: unknown })?.killed;
      } catch { /* unreadable error shape: generic reason below */ }
      if (code === 'ENOENT') return { error: 'ffmpeg not available on this machine' };
      return {
        error: killed
          ? 'ffmpeg frame extraction timed out'
          : 'ffmpeg frame extraction failed — frame unmeasured (detail withheld)',
      };
    }
    if (!(bytes instanceof Uint8Array) || bytes.length < expected
      || bytes.length > expected * 2) {
      const got = bytes instanceof Uint8Array ? bytes.length : 0;
      return {
        error: `ffmpeg produced ${got} byte(s), expected ${expected} for a ${NIGHT_FRAME_GRID_W}x${NIGHT_FRAME_GRID_H} rgb24 frame — frame unmeasured`,
      };
    }
    return {
      grid: pixelGridFromRgbBytes({
        width: NIGHT_FRAME_GRID_W,
        height: NIGHT_FRAME_GRID_H,
        bytes: bytes.subarray(0, expected),
        bytesPerPixel: 3,
        provenance: `local ffmpeg ${label} at ${seek}s, downscaled ${NIGHT_FRAME_GRID_W}x${NIGHT_FRAME_GRID_H} rgb24 (zero provider quota)`,
      }),
    };
  } catch {
    return { error: 'frame extraction params corrupt — frame unmeasured' };
  }
}

/**
 * Full sampler run for a generated reel: plan from scenes/assets,
 * extract frames for local files, assemble raw samples + provenance
 * record + strict audit. `resolveFile` maps an asset id to a local
 * path (geminiPipeline passes resolveMediaPath over materials);
 * returning null leaves that scene unmeasured by name.
 */
export function sampleNightLuminanceForRun(params: {
  scenes: readonly NightSamplerScene[];
  assets: readonly (NightSamplerAsset & { mediaUrl?: string | null })[];
  cardSurfaceHex?: string | null;
  resolveFile: (assetId: string) => string | null;
  measuredAt?: string;
  ffmpegPath?: string;
  exec?: NightFrameExec;
  fileExists?: (p: string) => boolean;
  totalCapMs?: number;
  nowMs?: () => number;
}): NightSamplerResult {
  const notes: string[] = [];
  let scenes: readonly NightSamplerScene[];
  let assets: readonly (NightSamplerAsset & { mediaUrl?: string | null })[];
  let cardSurfaceHex: string | null | undefined;
  let resolveFile: ((assetId: string) => string | null) | null;
  let measuredAtRaw: unknown;
  let ffmpegPath: string | undefined;
  let exec: NightFrameExec | undefined;
  let fileExists: ((p: string) => boolean) | undefined;
  let totalCapRaw: unknown;
  let nowMs: unknown;
  try {
    if (!isRec81(params)) throw new Error('corrupt');
    scenes = params.scenes;
    assets = params.assets;
    cardSurfaceHex = params.cardSurfaceHex;
    resolveFile = typeof params.resolveFile === 'function'
      ? params.resolveFile : null;
    measuredAtRaw = params.measuredAt;
    ffmpegPath = params.ffmpegPath;
    exec = params.exec;
    fileExists = params.fileExists;
    totalCapRaw = params.totalCapMs;
    nowMs = params.nowMs;
  } catch {
    const degraded = assembleNightSamples([], new Map(), {
      measuredAt: 'unrecorded',
    });
    appendNotes(degraded, [
      'Sampler params corrupt (throwing input) — no scene measured, '
      + 'night read unmeasured, never a pass.',
    ]);
    return degraded;
  }
  if (!Array.isArray(scenes)) {
    const degraded = assembleNightSamples([], new Map(), {
      measuredAt: 'unrecorded',
    });
    appendNotes(degraded, [
      'Sampler scenes corrupt (not a list) — no scene measured, '
      + 'night read unmeasured, never a pass.',
    ]);
    return degraded;
  }
  if (!resolveFile) {
    notes.push('resolveFile corrupt — no asset file resolved, frame scenes unmeasured.');
  }
  const totalScenesIn = scenes.length;
  const overCap = totalScenesIn > NIGHT_SAMPLER_MAX_SCENES;
  const carried = overCap ? scenes.slice(0, NIGHT_SAMPLER_MAX_SCENES) : scenes;
  if (overCap) {
    notes.push(
      `${totalScenesIn} scenes exceeds the ${NIGHT_SAMPLER_MAX_SCENES}-scene `
      + `sampler cap — only ${NIGHT_SAMPLER_MAX_SCENES} carried samples, `
      + `excess ${totalScenesIn - NIGHT_SAMPLER_MAX_SCENES} unmeasured, `
      + 'run rejected unmeasured rather than measured on a truncated set.',
    );
  }
  const cap = boundedTotalCapMs(totalCapRaw, notes);
  // Over-cap run is rejected whole: provenance withheld so every
  // carried scene reads unmeasured (card colour included).
  const measuredAt = overCap ? 'unrecorded' : gatedMeasuredAt(measuredAtRaw, notes);
  if (overCap && measuredAtRaw !== undefined) gatedMeasuredAt(measuredAtRaw, notes);
  const plan = planNightSampling(carried,
    Array.isArray(assets) ? assets.slice(0, 10_000) : [],
    { cardSurfaceHex });
  const frameResults = new Map<number, NightFrameResult>();
  const elapsed = elapsedReader(nowMs);
  for (const item of plan) {
    if (item.action !== 'frame_extract' || !item.assetId) continue;
    if (overCap) {
      frameResults.set(item.sceneNumber, {
        error: 'scene count exceeds sampler cap — frame not extracted, unmeasured',
      });
      continue;
    }
    const spent = elapsed();
    if (spent === null || spent > cap) {
      frameResults.set(item.sceneNumber, {
        error: `night sampler total cap ${cap}ms exhausted before this scene — unmeasured, disclosed`,
      });
      continue;
    }
    let filePath: string | null = null;
    try {
      filePath = resolveFile ? resolveFile(item.assetId) : null;
    } catch {
      filePath = null;
    }
    if (typeof filePath !== 'string' || !filePath) {
      frameResults.set(item.sceneNumber, {
        error: 'asset has no resolvable local file (remote/data URL or missing) — frame not extracted',
      });
      continue;
    }
    frameResults.set(
      item.sceneNumber,
      extractNightFrameGrid({
        filePath,
        seekSec: item.seekSec ?? 0,
        timeoutMs: Math.min(NIGHT_FRAME_TIMEOUT_MS,
          Math.max(250, cap - spent)),
        ffmpegPath,
        exec,
        fileExists,
      }),
    );
  }
  const result = assembleNightSamples(plan, frameResults, { measuredAt });
  if (overCap) result.totalScenes = totalScenesIn;
  appendNotes(result, notes);
  return result;
}

/**
 * Batch 32 rendered-composite night read: extract each scene's
 * midpoint frame from the FINISHED render file (captions/scrim/
 * crop/cards/grade in pixels — the source-frame limit of the
 * batch-31 sampler does not apply) and assemble samples +
 * provenance + strict audit. Fail-closed like the source sampler:
 * missing file/ffmpeg/timeout/short decode = that scene
 * unmeasured by name, partial cannot pass, unmeasured never
 * passes. Local ffmpeg only, zero provider quota; exec/fileExists
 * injectable so tests run on fakes with no live media.
 */
export function sampleCompositeNightForRender(params: {
  filePath: string;
  scenes: readonly CompositeNightScene[];
  renderedFile: CompositeNightRecord['renderedFile'];
  sourceSamples?: readonly SceneLuminanceSample[] | null;
  measuredAt?: string;
  ffmpegPath?: string;
  exec?: NightFrameExec;
  fileExists?: (p: string) => boolean;
  totalCapMs?: number;
  nowMs?: () => number;
}): CompositeNightResult {
  const notes: string[] = [];
  const degraded = (note: string): CompositeNightResult => {
    const result = assembleCompositeNightSamples([], new Map(), {
      measuredAt: 'unrecorded',
      renderedFile: {
        filename: 'unrecorded.mp4', sha256: null,
        width: null, height: null, durationSec: null,
      },
    });
    appendNotes(result, [note]);
    return result;
  };
  let filePath: string;
  let scenes: readonly CompositeNightScene[];
  let renderedFile: CompositeNightRecord['renderedFile'];
  let sourceSamples: readonly SceneLuminanceSample[] | null | undefined;
  let measuredAtRaw: unknown;
  let ffmpegPath: string | undefined;
  let exec: NightFrameExec | undefined;
  let fileExists: ((p: string) => boolean) | undefined;
  let totalCapRaw: unknown;
  let nowMs: unknown;
  try {
    if (!isRec81(params)) throw new Error('corrupt');
    filePath = params.filePath;
    scenes = params.scenes;
    renderedFile = params.renderedFile;
    sourceSamples = params.sourceSamples;
    measuredAtRaw = params.measuredAt;
    ffmpegPath = params.ffmpegPath;
    exec = params.exec;
    fileExists = params.fileExists;
    totalCapRaw = params.totalCapMs;
    nowMs = params.nowMs;
  } catch {
    return degraded(
      'Composite sampler params corrupt (throwing input) — no scene '
      + 'measured, composite read unmeasured, never a pass.',
    );
  }
  if (!Array.isArray(scenes)) {
    return degraded(
      'Composite sampler scenes corrupt (not a list) — no scene '
      + 'measured, composite read unmeasured, never a pass.',
    );
  }
  const totalScenesIn = scenes.length;
  const overCap = totalScenesIn > NIGHT_SAMPLER_MAX_SCENES;
  const carried = overCap ? scenes.slice(0, NIGHT_SAMPLER_MAX_SCENES) : scenes;
  if (overCap) {
    notes.push(
      `${totalScenesIn} scenes exceeds the ${NIGHT_SAMPLER_MAX_SCENES}-scene `
      + `sampler cap — only ${NIGHT_SAMPLER_MAX_SCENES} carried samples, `
      + `excess ${totalScenesIn - NIGHT_SAMPLER_MAX_SCENES} unmeasured, `
      + 'run rejected unmeasured rather than measured on a truncated set.',
    );
  }
  const cap = boundedTotalCapMs(totalCapRaw, notes);
  const measuredAt = overCap ? 'unrecorded' : gatedMeasuredAt(measuredAtRaw, notes);
  if (overCap && measuredAtRaw !== undefined) gatedMeasuredAt(measuredAtRaw, notes);
  let renderedDurationSec: number | null = null;
  try {
    renderedDurationSec = renderedFile?.durationSec ?? null;
  } catch {
    renderedDurationSec = null; // assembly flags the corrupt record whole
  }
  const plan = planCompositeNightSampling(carried, { renderedDurationSec });
  const frameResults = new Map<number, NightFrameResult>();
  const elapsed = elapsedReader(nowMs);
  for (const item of plan) {
    if (item.seekSec === null) continue;
    if (overCap) {
      frameResults.set(item.sceneNumber, {
        error: 'scene count exceeds sampler cap — frame not extracted, unmeasured',
      });
      continue;
    }
    const spent = elapsed();
    if (spent === null || spent > cap) {
      frameResults.set(item.sceneNumber, {
        error: `composite night sampler total cap ${cap}ms exhausted before this scene — unmeasured, disclosed`,
      });
      continue;
    }
    frameResults.set(
      item.sceneNumber,
      extractNightFrameGrid({
        filePath,
        seekSec: item.seekSec,
        timeoutMs: Math.min(NIGHT_FRAME_TIMEOUT_MS,
          Math.max(250, cap - spent)),
        ffmpegPath,
        exec,
        fileExists,
        provenanceLabel: 'rendered-composite frame',
      }),
    );
  }
  const result = assembleCompositeNightSamples(plan, frameResults, {
    measuredAt,
    renderedFile,
    sourceSamples: Array.isArray(sourceSamples)
      ? sourceSamples.slice(0, 512) : sourceSamples,
  });
  if (overCap) result.totalScenes = totalScenesIn;
  appendNotes(result, notes);
  return result;
}
