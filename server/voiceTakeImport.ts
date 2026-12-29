/**
 * Human voice-take import + scene alignment (batch 3, lane C).
 *
 * A recorded take (phone m4a, mp3, wav; webm/ogg/aac from the browser
 * recorder also accepted) is turned into a reel-ready voice track:
 *   probe (ffprobe) -> decode to 24 kHz mono WAV (the voice chain's
 *   format) -> silence-trim head/tail -> loudness-normalise to the
 *   voice target (-19 dBFS RMS / -1.5 dBFS peak, same as TTS lanes)
 *   -> speech segments via ffmpeg silencedetect -> segments aligned
 *   to the scene list -> per-scene pad / capped-tempo / trim ->
 *   one aligned WAV whose scene boundaries land on the scene cuts.
 *
 * Honesty rules:
 * - Never throws. Bad input returns { ok: false, reason } in plain
 *   language; partial alignment returns ok with warnings, unmatched
 *   scenes named, and silence (never invented speech) in their slots.
 * - Tempo correction reuses the voice chain's pitch-preserved plan
 *   (planVoiceTempo, cap x1.18). Speech is never rushed past the cap
 *   to fake a fit; batch 7 overflow beyond the cap EXTENDS the scene
 *   slot instead of cutting speech (disclosed per scene).
 * - Alignment is segment-level only. There is no word-level timing:
 *   the app's STT lane is currently failing, so nothing here claims
 *   to know which word lands where inside a segment. Segment->scene
 *   mapping is by order + duration fit, not by transcript.
 * - No voice cloning, no publishing: this only processes a take the
 *   user recorded and supplied.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { measureWavBase64Loudness, normalizeWavBase64 } from '../src/lib/audioProcessing';
import { applyVoiceTempoToWavBase64, planVoiceTempo } from './voiceChain';
import { groundingTextSensitive } from '../src/lib/groundingPolicy';
import { isSafeLocalStagedPath } from './ffprobeVerify';
import { VOICE_OVERALL_WPM_BAND } from '../src/lib/voiceDirection';

/** Batch 82 disclosed caps (were unbounded: 20k silence spans /
 * 2000 segments returned whole, DP alignment quadratic in them). */
export const VOICE_TAKE_MAX_SILENCE_SPANS = 1000;
export const VOICE_TAKE_MAX_SEGMENTS = 500;
export const VOICE_TAKE_MAX_SCENES = 200;
export const VOICE_TAKE_MAX_STDERR_CHARS = 4_000_000;
export const VOICE_TAKE_MAX_DURATION_SEC = 86_400;

/** Detail/path echo screen: sensitive text withheld whole. */
function screenVoiceDetail(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) return 'detail withheld (sensitive text screened)';
  const flat = raw.replace(/[\r\n\t]+/g, ' ').slice(0, 300);
  return groundingTextSensitive(flat)
    ? 'detail withheld (sensitive text screened)' : flat;
}

export const VOICE_TAKE_SAMPLE_RATE = 24000;
export const VOICE_TAKE_TARGET_RMS_DB = -19.0;
export const VOICE_TAKE_PEAK_CEILING_DB = -1.5;
/** Same cap as the TTS cadence correction in voiceChain. */
export const VOICE_TAKE_MAX_TEMPO = 1.18;

const SUPPORTED_EXTENSIONS = new Set(['.m4a', '.mp3', '.wav', '.aac', '.ogg', '.webm']);

export interface VoiceTakeSceneInput {
  sceneNumber?: number;
  durationSec: number;
  voiceoverLine?: string;
}

export interface SpeechSegment {
  index: number;
  /** Seconds from the start of the trimmed take. */
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface SceneAlignment {
  sceneIndex: number;
  sceneNumber: number;
  targetDurationSec: number;
  voiceoverLine: string;
  /** Segment indexes mapped to this scene (empty = unmatched). */
  segmentIndexes: number[];
  /** Speech span mapped here, including pauses inside the group. */
  speechSpanSec: number;
  /** speechSpanSec - targetDurationSec (positive = runs long). */
  driftSec: number;
  driftPct: number;
  /** Pitch-preserved tempo applied to this scene's audio (1 = none). */
  tempoApplied: number;
  tempoCapped: boolean;
  /** Silence padded after the speech to fill the scene slot. */
  padSec: number;
  /** Speech cut (batch 7: always 0 unless caller forces trim policy). */
  trimmedSec: number;
  /** Slot extension instead of cutting overflow speech. */
  extendedSec?: number;
  slotDurationSec?: number;
  status: 'aligned' | 'padded' | 'tempo_corrected' | 'trimmed_overflow' | 'unmatched_silence';
  /** Script words / speech span for this scene; null when unmatched
   * or no script line — pace is never invented from silence. */
  wordsPerMinute: number | null;
  /** Caption window on the aligned track: speech occupies the head
   * of the slot, so the caption ends when speech ends, not after
   * pad silence. Scene-slot estimate, NOT word sync (see limits).
   * Null when unmatched (no speech to caption). */
  captionStartSec: number | null;
  captionEndSec: number | null;
  warnings: string[];
}

export interface VoiceTakeAlignmentReport {
  sourcePath: string;
  sourceDurationSec: number;
  /** Silence removed from head/tail of the raw take. */
  headTrimSec: number;
  tailTrimSec: number;
  trimmedDurationSec: number;
  segments: SpeechSegment[];
  scenes: SceneAlignment[];
  /** Segments not placed in any scene (extra speech / false starts). */
  unplacedSegmentIndexes: number[];
  totalTargetSec: number;
  alignedDurationSec: number;
  loudness: { rmsDb: number; estimatedLufs: number; peakDb: number; clippedSamples: number };
  warnings: string[];
  /** What this alignment does NOT know, stated plainly for the UI. */
  limits: string[];
}

export type VoiceTakeImportResult =
  | {
      ok: true;
      /** Aligned WAV (24 kHz mono s16), base64 — same shape as voiceChain output. */
      alignedWavBase64: string;
      alignedWavPath?: string;
      report: VoiceTakeAlignmentReport;
    }
  | { ok: false; reason: string; detail?: string };

export interface VoiceTakeImportOptions {
  /** Also write the aligned WAV here (caller chooses; never inside the repo by default). */
  outputWavPath?: string;
  maxTempo?: number;
  /** silencedetect threshold, dBFS. Default -38. */
  silenceNoiseDb?: number;
  /** Minimum silence that splits segments, seconds. Default 0.35. */
  minSilenceSec?: number;
  /** Silence kept at head/tail after trimming, seconds. Default 0.08. */
  trimPadSec?: number;
  /** Batch 7 default extend_scene: never cut speech at tempo cap. */
  overflowPolicy?: 'extend_scene' | 'trim';
  /**
   * Batch 12D overall cap for every ffmpeg/ffprobe call combined
   * (probe+decode+detect+trim+per-segment fit+concat). Per-call
   * timeout is min(30s, remaining). Default unbounded-by-total
   * (standalone behaviour); the pipeline passes its voice budget.
   * On exhaustion the import fails honestly and the pipeline falls
   * back to the TTS chain, disclosed.
   */
  timeoutMs?: number;
}

// ---------------------------------------------------------------------------
// Pure helpers (exported for tests / coordinator reuse)
// ---------------------------------------------------------------------------

export interface SilenceSpan {
  startSec: number;
  endSec: number;
}

/* Batch 38 (BATCH37_OWNER_FIXES #7): pure helpers fail closed on
 * corrupt timing instead of inventing speech. Previously a silence
 * span past the take end derived speech beyond the take
 * ([{20,30}] on a 10s take -> segment 0-20s), NaN spans silently
 * vanished (dropped:0), and NaN/negative scene durations got an
 * invented 0.1s target with the segment still placed. Corrupt
 * input now throws; importVoiceTake catches and returns an honest
 * ok:false, so no speech is ever fabricated past the take end.
 * Sub-50ms ffmpeg rounding overruns are clamped, not thrown. */
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const SPAN_TOL_SEC = 0.05;
function reqTotal(totalDurationSec: unknown): number {
  if (!fin(totalDurationSec) || totalDurationSec <= 0 || totalDurationSec > VOICE_TAKE_MAX_DURATION_SEC) {
    // Never echo the corrupt value (guarantee/phone-shaped strings).
    throw new Error('totalDurationSec is corrupt (withheld); voice-take timing unmeasured');
  }
  return totalDurationSec;
}
function reqSpan(raw: SilenceSpan, total: number, what: string): SilenceSpan {
  let startRaw: unknown; let endRaw: unknown;
  try { startRaw = raw?.startSec; endRaw = raw?.endSec; } catch { startRaw = undefined; endRaw = undefined; }
  if (!fin(startRaw) || !fin(endRaw)) {
    throw new Error(`${what} span is corrupt (non-finite); voice-take timing unmeasured`);
  }
  if (startRaw < -SPAN_TOL_SEC || endRaw > total + SPAN_TOL_SEC) {
    throw new Error(
      `${what} span ${startRaw}-${endRaw}s lies outside the ${total}s take; refusing to invent speech past the take end`,
    );
  }
  const startSec = Math.min(total, Math.max(0, startRaw));
  const endSec = Math.min(total, Math.max(0, endRaw));
  if (endSec <= startSec) {
    throw new Error(`${what} span ${startRaw}-${endRaw}s is empty/reversed; voice-take timing unmeasured`);
  }
  return { startSec, endSec };
}

/** Parse ffmpeg silencedetect stderr into silence spans. */
export function parseSilenceDetectOutput(stderr: string, totalDurationSec: number): SilenceSpan[] {
  const total = reqTotal(totalDurationSec);
  if (typeof stderr !== 'string' || stderr.length > VOICE_TAKE_MAX_STDERR_CHARS) {
    throw new Error('silencedetect output is corrupt/oversize (withheld); voice-take timing unmeasured');
  }
  const spans: SilenceSpan[] = [];
  let pendingStart: number | null = null;
  for (const line of stderr.split('\n')) {
    const start = line.match(/silence_start:\s*(-?\d+(?:\.\d+)?)/);
    if (start) {
      if (pendingStart !== null) {
        throw new Error('silencedetect output has consecutive silence_start lines; timing unmeasured');
      }
      pendingStart = parseFloat(start[1]);
      continue;
    }
    const end = line.match(/silence_end:\s*(-?\d+(?:\.\d+)?)/);
    if (end) {
      if (pendingStart === null) {
        throw new Error('silencedetect output has silence_end without silence_start; timing unmeasured');
      }
      spans.push(reqSpan({ startSec: pendingStart, endSec: parseFloat(end[1]) }, total, 'silence'));
      if (spans.length > VOICE_TAKE_MAX_SILENCE_SPANS) {
        throw new Error(`silence spans exceed the disclosed ${VOICE_TAKE_MAX_SILENCE_SPANS}-span cap; voice-take timing unmeasured`);
      }
      pendingStart = null;
    }
  }
  if (pendingStart !== null) {
    // Trailing silence runs to the take end; a start at/past the end
    // (within rounding) is no span at all, beyond it is corrupt.
    if (pendingStart > total + SPAN_TOL_SEC) {
      throw new Error(`silence starts at ${pendingStart}s past the ${total}s take; refusing to invent speech`);
    }
    if (pendingStart < total) {
      spans.push(reqSpan({ startSec: pendingStart, endSec: total }, total, 'silence'));
    }
  }
  for (let i = 1; i < spans.length; i++) {
    if (spans[i].startSec < spans[i - 1].endSec - SPAN_TOL_SEC) {
      throw new Error('silence spans overlap or are out of order; voice-take timing unmeasured');
    }
  }
  return spans;
}

/**
 * Speech segments = the gaps between silence spans. Segments shorter
 * than `minSegmentSec` (clicks, breaths) are dropped and reported via
 * the returned `dropped` count rather than silently merged.
 */
export function deriveSpeechSegments(
  silences: SilenceSpan[],
  totalDurationSec: number,
  minSegmentSec = 0.25
): { segments: Array<{ startSec: number; endSec: number }>; dropped: number } {
  const total = reqTotal(totalDurationSec);
  if (!fin(minSegmentSec) || minSegmentSec <= 0 || minSegmentSec > 60) {
    throw new Error('minSegmentSec is corrupt (withheld); voice-take timing unmeasured');
  }
  if (!Array.isArray(silences) || silences.length > VOICE_TAKE_MAX_SILENCE_SPANS) {
    throw new Error(`silence spans are corrupt or exceed the disclosed ${VOICE_TAKE_MAX_SILENCE_SPANS}-span cap; voice-take timing unmeasured`);
  }
  // Validate BEFORE deriving: corrupt spans are disclosed by the
  // throw, never silently dropped into invented speech.
  const validated = silences.map((sp) => reqSpan(sp, total, 'silence'));
  const sorted = validated.sort((a, b) => a.startSec - b.startSec);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].startSec < sorted[i - 1].endSec - SPAN_TOL_SEC) {
      throw new Error('silence spans overlap; voice-take timing unmeasured');
    }
  }
  const raw: Array<{ startSec: number; endSec: number }> = [];
  let cursor = 0;
  for (const silence of sorted) {
    if (silence.startSec > cursor) raw.push({ startSec: cursor, endSec: silence.startSec });
    cursor = Math.max(cursor, silence.endSec);
  }
  if (cursor < total) raw.push({ startSec: cursor, endSec: total });
  const segments = raw.filter((s) => s.endSec - s.startSec >= minSegmentSec);
  if (segments.length > VOICE_TAKE_MAX_SEGMENTS) {
    throw new Error(`speech segments exceed the disclosed ${VOICE_TAKE_MAX_SEGMENTS}-segment cap; voice-take timing unmeasured`);
  }
  return { segments, dropped: raw.length - segments.length };
}

export interface SegmentSceneAssignment {
  /** Per scene: segment indexes (contiguous, order-preserving) or []. */
  sceneSegments: number[][];
  unplacedSegmentIndexes: number[];
}

/**
 * Order-preserving segment->scene assignment by dynamic programming.
 * Each scene takes a contiguous group of segments or none; each
 * segment is used at most once. Cost is relative duration mismatch
 * (group span incl. internal pauses vs scene duration), with fixed
 * penalties for an unmatched scene and for leaving speech unplaced,
 * so the optimiser prefers placing speech over dropping it but will
 * not force a wildly wrong fit. Deterministic; ties keep the
 * earliest assignment.
 */
export function alignSegmentsToScenes(
  segments: SpeechSegment[],
  scenes: VoiceTakeSceneInput[]
): SegmentSceneAssignment {
  if (!Array.isArray(segments) || !Array.isArray(scenes)
    || segments.length > VOICE_TAKE_MAX_SEGMENTS
    || scenes.length > VOICE_TAKE_MAX_SCENES) {
    throw new Error(`segments/scenes are corrupt or exceed disclosed caps (${VOICE_TAKE_MAX_SEGMENTS} segments / ${VOICE_TAKE_MAX_SCENES} scenes); alignment unmeasured`);
  }
  scenes.forEach((scene, i) => {
    let dur: unknown;
    try { dur = scene?.durationSec; } catch { dur = undefined; }
    if (!fin(dur) || dur <= 0 || dur > 3600) {
      throw new Error(
        `scene ${i + 1} durationSec is corrupt (withheld); refusing to invent a target duration`,
      );
    }
  });
  let prevEnd = -Infinity;
  segments.forEach((seg, i) => {
    let s0: unknown; let s1: unknown; let sd: unknown; let sIdx: unknown;
    try {
      s0 = seg?.startSec; s1 = seg?.endSec; sd = seg?.durationSec; sIdx = seg?.index;
    } catch { s0 = undefined; s1 = undefined; sd = undefined; sIdx = undefined; }
    if (!fin(s0) || !fin(s1) || !fin(sd)
      || s0 < 0 || s1 <= s0
      || s1 > VOICE_TAKE_MAX_DURATION_SEC || sd > VOICE_TAKE_MAX_DURATION_SEC
      || (sIdx !== undefined && (!Number.isInteger(sIdx) || (sIdx as number) < 0))
      || Math.abs(sd - (s1 - s0)) > 0.02) {
      throw new Error(`speech segment ${i + 1} timing is corrupt/out of range (withheld); alignment unmeasured`);
    }
    if ((s0 as number) < prevEnd - SPAN_TOL_SEC) {
      throw new Error(`speech segment ${i + 1} overlaps the previous segment; alignment unmeasured`);
    }
    prevEnd = Math.max(prevEnd, s1 as number);
  });
  const S = scenes.length;
  const G = segments.length;
  const UNMATCHED_PENALTY = 2.5;
  const UNPLACED_PENALTY = 1.0;
  // dp[i][j] = min cost for scenes[i..] with segments[j..] remaining.
  const dp: number[][] = Array.from({ length: S + 1 }, () => new Array(G + 1).fill(Infinity));
  const choice: Array<Array<{ take: number } | null>> = Array.from({ length: S + 1 }, () =>
    new Array(G + 1).fill(null)
  );
  for (let j = 0; j <= G; j++) dp[S][j] = (G - j) * UNPLACED_PENALTY;
  for (let i = S - 1; i >= 0; i--) {
    const target = scenes[i].durationSec;
    for (let j = G; j >= 0; j--) {
      // Option A: scene unmatched.
      let best = UNMATCHED_PENALTY + dp[i + 1][j];
      let bestTake = 0;
      // Option B: scene takes segments j..k-1.
      for (let k = j + 1; k <= G; k++) {
        const span = segments[k - 1].endSec - segments[j].startSec;
        const rel = (span - target) / Math.max(target, 0.5);
        const cost = Math.min(rel * rel, 9) + 0.02 * (k - j - 1) + dp[i + 1][k];
        if (cost < best - 1e-9) {
          best = cost;
          bestTake = k - j;
        }
        // Span only grows with k; once far past target, stop.
        if (span > target * 2.2 && k - j >= 1) break;
      }
      dp[i][j] = best;
      choice[i][j] = { take: bestTake };
    }
  }
  const sceneSegments: number[][] = [];
  let j = 0;
  for (let i = 0; i < S; i++) {
    const take = choice[i][j]?.take ?? 0;
    sceneSegments.push(Array.from({ length: take }, (_, t) => j + t));
    j += take;
  }
  return {
    sceneSegments,
    unplacedSegmentIndexes: Array.from({ length: G - j }, (_, t) => j + t),
  };
}

/** Script words in a voiceover line (0 for missing/corrupt). */
export function voiceTakeLineWords(line: unknown): number {
  return typeof line === 'string'
    ? line.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0;
}

/**
 * Human-take pace/loudness/trim audit (19 Dec panel: same fixture
 * take drove both cells, voice 4/4 deaf — nothing named pace, pad
 * share, clipping or excess trim). Pure over the alignment report
 * facts; returns disclosure warnings only, never edits audio.
 * Loudness target is the voice target (-19 dBFS RMS / -1.5 peak);
 * the aligned track includes pad silence, so RMS is judged with a
 * wide 4dB tolerance and clipping/peak judged exactly.
 */
export function auditVoiceTakeQuality(input: {
  scenes: Array<Pick<SceneAlignment, 'sceneNumber' | 'wordsPerMinute' | 'padSec' | 'slotDurationSec' | 'targetDurationSec' | 'status'>>;
  loudness: { rmsDb: number; peakDb: number; clippedSamples: number };
  headTrimSec: number;
  tailTrimSec: number;
}): string[] {
  const out: string[] = [];
  const scenes = Array.isArray(input?.scenes) ? input.scenes : [];
  const { min, max } = VOICE_OVERALL_WPM_BAND;
  for (const sc of scenes) {
    const wpm = sc?.wordsPerMinute;
    if (typeof wpm === 'number' && Number.isFinite(wpm) && (wpm > max || wpm < min)) {
      out.push(`Scene ${sc.sceneNumber} read at ~${wpm}wpm (${wpm > max ? 'rushed' : 'dragging'} vs the ${min}-${max}wpm band) — re-record that line at a steadier pace or accept it disclosed.`);
    }
  }
  const slotTotal = scenes.reduce((a, sc) => a + (sc.slotDurationSec ?? sc.targetDurationSec ?? 0), 0);
  const padTotal = scenes.reduce((a, sc) => a + (sc.padSec ?? 0), 0);
  if (slotTotal > 0 && padTotal / slotTotal > 0.25) {
    out.push(`${Math.round((padTotal / slotTotal) * 100)}% of the aligned voice track is pad silence (${padTotal.toFixed(1)}s of ${slotTotal.toFixed(1)}s) — the take is much shorter than the scene list; captions/voice will feel sparse.`);
  }
  const loud = input?.loudness;
  if (loud && Number.isFinite(loud.clippedSamples) && loud.clippedSamples > 0) {
    out.push(`Aligned take still has ${loud.clippedSamples} clipped sample(s) after normalisation — the recording was too hot; re-record further from the mic.`);
  }
  if (loud && Number.isFinite(loud.peakDb) && loud.peakDb > -1.0) {
    out.push(`Aligned take peak ${loud.peakDb}dBFS is above the -1.5dBFS voice ceiling — disclosed, not hidden by the RMS figure.`);
  }
  if (loud && Number.isFinite(loud.rmsDb) && Math.abs(loud.rmsDb - VOICE_TAKE_TARGET_RMS_DB) > 4) {
    out.push(`Aligned take loudness ${loud.rmsDb}dBFS RMS is far from the ${VOICE_TAKE_TARGET_RMS_DB}dBFS voice target (pad silence included) — check the take level before approval.`);
  }
  if (Number.isFinite(input?.headTrimSec) && input.headTrimSec > 2) {
    out.push(`${input.headTrimSec.toFixed(1)}s of head silence was trimmed — if that was a false start, check the first line is complete.`);
  }
  if (Number.isFinite(input?.tailTrimSec) && input.tailTrimSec > 2) {
    out.push(`${input.tailTrimSec.toFixed(1)}s of tail silence was trimmed — check the last line was not cut short.`);
  }
  return out;
}

// ---------------------------------------------------------------------------
// ffmpeg plumbing (never throws to caller; errors become reasons)
// ---------------------------------------------------------------------------

function run(cmd: string, args: string[], timeoutMs = 30_000): { ok: boolean; stdout: string; stderr: string } {
  const res = spawnSync(cmd, args, { timeout: timeoutMs, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return {
    ok: res.status === 0 && !res.error,
    stdout: res.stdout ?? '',
    stderr: (res.stderr ?? '') + (res.error ? ` ${res.error.message}` : ''),
  };
}

export function probeVoiceTake(filePath: string, timeoutMs = 30_000): { ok: true; durationSec: number; codec: string } | { ok: false; reason: string } {
  if (!isSafeLocalStagedPath(filePath)) {
    return { ok: false, reason: 'Voice take path is not a safe local path (withheld).' };
  }
  const boundedTimeout = fin(timeoutMs) ? Math.max(500, Math.min(30_000, timeoutMs)) : 30_000;
  const res = run('ffprobe', [
    '-v', 'error', '-select_streams', 'a:0',
    '-show_entries', 'stream=codec_name', '-show_entries', 'format=duration',
    '-of', 'json', filePath,
  ], boundedTimeout);
  if (!res.ok) return { ok: false, reason: 'ffprobe could not read this file — it may be corrupt or not audio.' };
  try {
    const parsed = JSON.parse(res.stdout) as {
      streams?: Array<{ codec_name?: string }>;
      format?: { duration?: string };
    };
    const durationSec = parseFloat(parsed.format?.duration ?? '');
    const codec = parsed.streams?.[0]?.codec_name ?? '';
    if (!codec || !/^[a-z0-9_]+$/.test(codec)) return { ok: false, reason: 'No audio stream found in this file.' };
    if (!Number.isFinite(durationSec) || durationSec <= 0 || durationSec > VOICE_TAKE_MAX_DURATION_SEC) {
      return { ok: false, reason: 'Audio duration could not be determined.' };
    }
    return { ok: true, durationSec, codec };
  } catch {
    return { ok: false, reason: 'ffprobe output could not be parsed.' };
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

export function importVoiceTake(
  filePath: string,
  scenes: VoiceTakeSceneInput[],
  options: VoiceTakeImportOptions = {}
): VoiceTakeImportResult {
  try {
    return importVoiceTakeInner(filePath, scenes, options);
  } catch (err) {
    return {
      ok: false,
      reason: 'Voice take import failed unexpectedly; the take was not modified.',
      // Getter-safe + screened: error text never echoes verbatim.
      detail: screenVoiceDetail(err instanceof Error ? err.message : undefined),
    };
  }
}

function importVoiceTakeInner(
  filePath: string,
  scenes: VoiceTakeSceneInput[],
  options: VoiceTakeImportOptions
): VoiceTakeImportResult {
  if (!filePath || typeof filePath !== 'string') {
    return { ok: false, reason: 'No voice take file was supplied.' };
  }
  if (!isSafeLocalStagedPath(filePath)) {
    return { ok: false, reason: 'Voice take path is not a safe local path (withheld); the take was not modified.' };
  }
  if (!fs.existsSync(filePath)) {
    // Path never echoes (guarantee/phone/credential-shaped names).
    return { ok: false, reason: 'Voice take file not found (path withheld).' };
  }
  const ext = path.extname(filePath).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      reason: 'Unsupported voice take format (withheld). Use m4a, mp3 or wav (browser webm/ogg also accepted).',
    };
  }
  // Batch 38: never silently drop a corrupt scene — dropping one
  // shifts every later segment onto the wrong scene. Any invalid
  // scene fails the import honestly instead.
  if (!Array.isArray(scenes) || !scenes.length || scenes.length > VOICE_TAKE_MAX_SCENES) {
    return { ok: false, reason: `No scenes, or more than the disclosed ${VOICE_TAKE_MAX_SCENES}-scene cap, were supplied to align against.` };
  }
  const badScene = scenes.findIndex((sc) => {
    try {
      return !sc || !fin(sc.durationSec) || sc.durationSec <= 0 || sc.durationSec > 3600
        || (sc.voiceoverLine !== undefined
          && (typeof sc.voiceoverLine !== 'string' || sc.voiceoverLine.length > 10_000))
        || (sc.sceneNumber !== undefined
          && (!Number.isInteger(sc.sceneNumber) || sc.sceneNumber < 0));
    } catch { return true; }
  });
  if (badScene >= 0) {
    return {
      ok: false,
      reason: `Scene ${badScene + 1} is corrupt (withheld); fix the scene list and re-import the take.`,
    };
  }
  const validScenes = scenes;
  // Getter-safe option snapshot (a throwing accessor fails closed
  // with a generic reason, never an echoed throw).
  let opts: VoiceTakeImportOptions;
  try {
    opts = {
      overflowPolicy: options?.overflowPolicy, timeoutMs: options?.timeoutMs,
      outputWavPath: options?.outputWavPath, silenceNoiseDb: options?.silenceNoiseDb,
      minSilenceSec: options?.minSilenceSec, trimPadSec: options?.trimPadSec,
      maxTempo: options?.maxTempo,
    };
  } catch {
    return { ok: false, reason: 'Voice take options are unreadable (withheld); the take was not modified.' };
  }
  if (opts.overflowPolicy !== undefined
    && opts.overflowPolicy !== 'extend_scene' && opts.overflowPolicy !== 'trim') {
    return { ok: false, reason: 'Voice take overflow policy is corrupt; the take was not modified.' };
  }
  if (opts.timeoutMs !== undefined && (!fin(opts.timeoutMs) || opts.timeoutMs < 0 || opts.timeoutMs > 600_000)) {
    return { ok: false, reason: 'Voice take time budget is corrupt/out of bound; the take was not modified.' };
  }
  if (opts.outputWavPath !== undefined && !isSafeLocalStagedPath(opts.outputWavPath)) {
    return { ok: false, reason: 'Voice take output path is not a safe local path (withheld); the take was not modified.' };
  }

  // Batch 12D: one clock for every ffmpeg call in the import.
  const importDeadlineAtMs =
    opts.timeoutMs !== undefined ? Date.now() + Math.max(0, opts.timeoutMs) : null;
  const importRemainingMs = () =>
    importDeadlineAtMs === null ? 30_000 : Math.max(0, importDeadlineAtMs - Date.now());
  const runCapped = (cmd: string, args: string[]) =>
    run(cmd, args, Math.max(500, Math.min(30_000, importRemainingMs())));
  const probe = probeVoiceTake(filePath, importRemainingMs());
  if (!probe.ok) return probe;
  if (probe.durationSec < 0.5) {
    return { ok: false, reason: `Voice take is only ${probe.durationSec.toFixed(2)}s — too short to drive a reel.` };
  }

  const silenceNoiseDb = opts.silenceNoiseDb ?? -38;
  const minSilenceSec = opts.minSilenceSec ?? 0.35;
  const trimPadSec = opts.trimPadSec ?? 0.08;
  const maxTempo = opts.maxTempo ?? VOICE_TAKE_MAX_TEMPO;
  // Batch 38: corrupt detector/tempo options previously spliced
  // NaN into ffmpeg args; a failed detect then read as "no silence"
  // and invented speech across the whole take.
  if (!fin(silenceNoiseDb) || silenceNoiseDb < -80 || silenceNoiseDb > 0
    || !fin(minSilenceSec) || minSilenceSec <= 0 || minSilenceSec > 10
    || !fin(trimPadSec) || trimPadSec < 0 || trimPadSec > 5
    || !fin(maxTempo) || maxTempo < 1 || maxTempo > 2) {
    return { ok: false, reason: 'Voice take detection/tempo options are corrupt; the take was not modified.' };
  }
  const warnings: string[] = [];

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-voicetake-'));
  try {
    // 1. Decode to the voice chain's WAV format.
    const decodedPath = path.join(tmpDir, 'decoded.wav');
    const decode = runCapped('ffmpeg', [
      '-y', '-v', 'error', '-i', filePath,
      '-ac', '1', '-ar', String(VOICE_TAKE_SAMPLE_RATE), '-sample_fmt', 's16', decodedPath,
    ]);
    if (!decode.ok || !fs.existsSync(decodedPath)) {
      return { ok: false, reason: 'ffmpeg could not decode this take to WAV.', detail: screenVoiceDetail(decode.stderr) };
    }

    // 2. Silence detection on the decoded take.
    const detect = runCapped('ffmpeg', [
      '-hide_banner', '-i', decodedPath,
      '-af', `silencedetect=noise=${silenceNoiseDb}dB:d=${minSilenceSec}`,
      '-f', 'null', '-',
    ]);
    if (!detect.ok) {
      return {
        ok: false,
        reason: 'ffmpeg silence detection failed on this take; speech timing is unmeasured, so no alignment was invented.',
        detail: screenVoiceDetail(detect.stderr),
      };
    }
    const silences = parseSilenceDetectOutput(detect.stderr, probe.durationSec);
    const { segments: rawSegments, dropped } = deriveSpeechSegments(silences, probe.durationSec);
    if (!rawSegments.length) {
      return {
        ok: false,
        reason: `No speech detected in this take (silence threshold ${silenceNoiseDb} dB). It may be silent, too quiet, or room noise only.`,
      };
    }
    if (dropped > 0) {
      warnings.push(`${dropped} sub-0.25s sound(s) ignored as clicks/breaths, not speech.`);
    }

    // 3. Trim head/tail silence (keep a small pad so onsets survive).
    const speechStart = rawSegments[0].startSec;
    const speechEnd = rawSegments[rawSegments.length - 1].endSec;
    const trimStart = Math.max(0, speechStart - trimPadSec);
    const trimEnd = Math.min(probe.durationSec, speechEnd + trimPadSec);
    const trimmedDurationSec = round2(trimEnd - trimStart);
    const trimmedPath = path.join(tmpDir, 'trimmed.wav');
    const trim = runCapped('ffmpeg', [
      '-y', '-v', 'error', '-ss', trimStart.toFixed(3), '-to', trimEnd.toFixed(3),
      '-i', decodedPath, '-ac', '1', '-ar', String(VOICE_TAKE_SAMPLE_RATE),
      '-sample_fmt', 's16', trimmedPath,
    ]);
    if (!trim.ok) return { ok: false, reason: 'ffmpeg failed trimming head/tail silence.', detail: screenVoiceDetail(trim.stderr) };

    // 4. Loudness-normalise to the voice target (same as TTS lanes).
    const normalized = normalizeWavBase64(fs.readFileSync(trimmedPath).toString('base64'), {
      targetRmsDb: VOICE_TAKE_TARGET_RMS_DB,
      peakCeilingDb: VOICE_TAKE_PEAK_CEILING_DB,
    });
    const normalizedPath = path.join(tmpDir, 'normalized.wav');
    fs.writeFileSync(normalizedPath, Buffer.from(normalized.normalizedBase64, 'base64'));

    // Segments re-based onto the trimmed timeline.
    const segments: SpeechSegment[] = rawSegments.map((s, index) => {
      const startSec = round2(Math.max(0, s.startSec - trimStart));
      const endSec = round2(Math.min(trimmedDurationSec, s.endSec - trimStart));
      return { index, startSec, endSec, durationSec: round2(endSec - startSec) };
    });

    // 5. Align segments to scenes.
    const assignment = alignSegmentsToScenes(segments, validScenes);
    if (assignment.unplacedSegmentIndexes.length) {
      warnings.push(
        `${assignment.unplacedSegmentIndexes.length} speech segment(s) did not fit any scene and were left out of the aligned track (extra speech or false start).`
      );
    }

    // 6. Build per-scene audio: extract group, capped tempo, pad/trim.
    const sceneReports: SceneAlignment[] = [];
    const sceneWavPaths: string[] = [];
    let slotCursorSec = 0;
    validScenes.forEach((scene, sceneIndex) => {
      const target = round2(scene.durationSec);
      const segIdx = assignment.sceneSegments[sceneIndex];
      const sceneWarnings: string[] = [];
      const outPath = path.join(tmpDir, `scene-${sceneIndex}.wav`);
      sceneWavPaths.push(outPath);

      if (!segIdx.length) {
        sceneWarnings.push(
          `Scene ${scene.sceneNumber ?? sceneIndex + 1} has no matching speech — silence fills its ${target}s slot. Re-record covering this line, or shorten the scene list.`
        );
        runCapped('ffmpeg', [
          '-y', '-v', 'error', '-f', 'lavfi',
          '-i', `anullsrc=r=${VOICE_TAKE_SAMPLE_RATE}:cl=mono`,
          '-t', target.toFixed(3), '-sample_fmt', 's16', outPath,
        ]);
        sceneReports.push({
          sceneIndex,
          sceneNumber: scene.sceneNumber ?? sceneIndex + 1,
          targetDurationSec: target,
          voiceoverLine: scene.voiceoverLine ?? '',
          segmentIndexes: [],
          speechSpanSec: 0,
          driftSec: round2(-target),
          driftPct: -100,
          tempoApplied: 1,
          tempoCapped: false,
          padSec: target,
          trimmedSec: 0,
          status: 'unmatched_silence',
          wordsPerMinute: null,
          captionStartSec: null,
          captionEndSec: null,
          warnings: sceneWarnings,
        });
        slotCursorSec = round2(slotCursorSec + target);
        return;
      }

      const groupStart = segments[segIdx[0]].startSec;
      const groupEnd = segments[segIdx[segIdx.length - 1]].endSec;
      const span = round2(groupEnd - groupStart);
      const driftSec = round2(span - target);
      const driftPct = Math.round((driftSec / target) * 1000) / 10;
      if (Math.abs(driftPct) > 35) {
        sceneWarnings.push(
          `Scene ${scene.sceneNumber ?? sceneIndex + 1} timing drift ${driftSec > 0 ? '+' : ''}${driftSec}s (${driftPct}%) vs its ${target}s slot — check the line was read for this scene.`
        );
      }

      // Extract the group, then reuse the voice chain's tempo plan.
      const extractPath = path.join(tmpDir, `extract-${sceneIndex}.wav`);
      runCapped('ffmpeg', [
        '-y', '-v', 'error', '-ss', groupStart.toFixed(3), '-to', groupEnd.toFixed(3),
        '-i', normalizedPath, '-ac', '1', '-ar', String(VOICE_TAKE_SAMPLE_RATE),
        '-sample_fmt', 's16', extractPath,
      ]);
      const tempoPlan = planVoiceTempo({ durationSec: span, targetDurationSec: target, maxTempo });
      let sceneBase64 = fs.readFileSync(extractPath).toString('base64');
      if (tempoPlan.applied) {
        try {
          sceneBase64 = applyVoiceTempoToWavBase64(sceneBase64, tempoPlan.tempo);
        } catch {
          sceneWarnings.push('Tempo correction failed in ffmpeg; original timing kept for this scene.');
        }
      }
      const afterTempoSec = tempoPlan.applied ? tempoPlan.expectedDurationSec : span;
      const overflowSec = round2(Math.max(0, afterTempoSec - target));
      const extendScene = (opts.overflowPolicy ?? 'extend_scene') === 'extend_scene';
      const extendedSec = extendScene ? overflowSec : 0;
      const slotDurationSec = round2(target + extendedSec);
      const padSec = round2(Math.max(0, slotDurationSec - afterTempoSec));
      const trimmedSec = extendScene ? 0 : overflowSec;
      if (extendedSec > 0.05) {
        sceneWarnings.push(
          `Scene ${scene.sceneNumber ?? sceneIndex + 1}: speech ran ${extendedSec}s past its ${target}s slot after the x${maxTempo} tempo cap — scene slot extended to ${slotDurationSec}s instead of cutting speech. Guided re-record to the script cue would keep the original pacing.`
        );
      } else if (trimmedSec > 0.05) {
        sceneWarnings.push(
          `Scene ${scene.sceneNumber ?? sceneIndex + 1}: ${trimmedSec}s of speech overflowed after the x${maxTempo} tempo cap and was cut (trim policy explicitly requested).`
        );
      } else if (padSec > Math.max(0.8, target * 0.4)) {
        sceneWarnings.push(
          `Scene ${scene.sceneNumber ?? sceneIndex + 1}: ${padSec}s of silence padded after the line — the read was much shorter than the slot.`
        );
      }

      // Fit exactly to the slot: pad with silence, trim overflow.
      const fittedPath = path.join(tmpDir, `fitted-${sceneIndex}.wav`);
      fs.writeFileSync(fittedPath, Buffer.from(sceneBase64, 'base64'));
      const fit = runCapped('ffmpeg', [
        '-y', '-v', 'error', '-i', fittedPath,
        '-af', `apad=whole_dur=${slotDurationSec.toFixed(3)},atrim=0:${slotDurationSec.toFixed(3)}`,
        '-ac', '1', '-ar', String(VOICE_TAKE_SAMPLE_RATE), '-sample_fmt', 's16', outPath,
      ]);
      if (!fit.ok) {
        // Fall back to the unfitted extract rather than losing the scene.
        fs.copyFileSync(fittedPath, outPath);
        sceneWarnings.push('Exact scene-slot fitting failed in ffmpeg; unfitted audio kept for this scene.');
      }

      sceneReports.push({
        sceneIndex,
        sceneNumber: scene.sceneNumber ?? sceneIndex + 1,
        targetDurationSec: target,
        voiceoverLine: scene.voiceoverLine ?? '',
        segmentIndexes: segIdx,
        speechSpanSec: span,
        driftSec,
        driftPct,
        tempoApplied: tempoPlan.applied ? tempoPlan.tempo : 1,
        tempoCapped: tempoPlan.capped,
        padSec,
        trimmedSec,
        extendedSec,
        slotDurationSec,
        status:
          trimmedSec > 0.05
            ? 'trimmed_overflow'
            : tempoPlan.applied
              ? 'tempo_corrected'
              : padSec > 0.15
                ? 'padded'
                : 'aligned',
        wordsPerMinute: (() => {
          const words = voiceTakeLineWords(scene.voiceoverLine);
          return words > 0 && span > 0 ? Math.round((words / span) * 60) : null;
        })(),
        captionStartSec: round2(slotCursorSec),
        captionEndSec: round2(slotCursorSec + Math.min(afterTempoSec, slotDurationSec)),
        warnings: sceneWarnings,
      });
      slotCursorSec = round2(slotCursorSec + slotDurationSec);
    });

    // 7. Concatenate scene slots into the aligned track.
    const listPath = path.join(tmpDir, 'concat.txt');
    fs.writeFileSync(listPath, sceneWavPaths.map((p) => `file '${p}'`).join('\n'));
    const alignedPath = path.join(tmpDir, 'aligned.wav');
    const concat = runCapped('ffmpeg', [
      '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', listPath,
      '-ac', '1', '-ar', String(VOICE_TAKE_SAMPLE_RATE), '-sample_fmt', 's16', alignedPath,
    ]);
    if (!concat.ok || !fs.existsSync(alignedPath)) {
      return { ok: false, reason: 'ffmpeg failed assembling the aligned voice track.', detail: screenVoiceDetail(concat.stderr) };
    }
    const alignedWavBase64 = fs.readFileSync(alignedPath).toString('base64');
    const loudness = measureWavBase64Loudness(alignedWavBase64);

    let alignedWavPath: string | undefined;
    if (opts.outputWavPath) {
      fs.mkdirSync(path.dirname(opts.outputWavPath), { recursive: true });
      fs.copyFileSync(alignedPath, opts.outputWavPath);
      alignedWavPath = opts.outputWavPath;
    }

    const totalTargetSec = round2(sceneReports.reduce((a, s) => a + (s.slotDurationSec ?? s.targetDurationSec), 0));
    return {
      ok: true,
      alignedWavBase64,
      alignedWavPath,
      report: {
        sourcePath: filePath,
        sourceDurationSec: round2(probe.durationSec),
        headTrimSec: round2(trimStart),
        tailTrimSec: round2(probe.durationSec - trimEnd),
        trimmedDurationSec,
        segments,
        scenes: sceneReports,
        unplacedSegmentIndexes: assignment.unplacedSegmentIndexes,
        totalTargetSec,
        alignedDurationSec: loudness.durationSec,
        loudness: {
          rmsDb: loudness.rmsDb,
          estimatedLufs: loudness.estimatedLufs,
          peakDb: loudness.peakDb,
          clippedSamples: loudness.clippedSamples,
        },
        warnings: [...warnings, ...sceneReports.flatMap((s) => s.warnings),
          ...auditVoiceTakeQuality({
            scenes: sceneReports, loudness,
            headTrimSec: round2(trimStart),
            tailTrimSec: round2(probe.durationSec - trimEnd),
          })],
        limits: [
          'Segment-level alignment only: no word-level timing (STT lane is currently failing), so captions cannot be word-synced to this take yet.',
          'Caption windows (captionStartSec/captionEndSec) are scene-slot estimates ending at measured speech end, not word sync; pad silence after a line is not captioned.',
          'Segments are matched to scenes by order and duration fit, not by transcript — a take read in a different order than the scene list will misalign.',
          `Tempo correction is capped at x${maxTempo} (pitch-preserved); longer overflows extend the scene slot and are disclosed — speech is not cut or rushed.`,
        ],
      },
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
