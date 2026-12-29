/**
 * Batch 30 piece C — ffprobe stream verification (dry build).
 *
 * Implements the design owed in docs/batch29-wiring-sniff-ffprobe.md §5.
 * Content sniffing (batch 29) proves a container signature only; this
 * module proves the staged file actually probes as the claimed kind:
 * container, streams, codecs, dimensions, duration, fps and audio
 * presence are checked against the declared kind / sniffed family /
 * claimed extension. Corrupt, truncated or mismatched media BLOCKS.
 * A missing ffprobe binary, a timeout, or an unparseable probe reads
 * UNMEASURED by name — never a pass.
 *
 * Safety: the default runner is execFile with an argument array (no
 * shell, no filename interpolation), a hard timeout and an output cap.
 * The staged path must not look like an option (leading '-'). Tests
 * inject a fake runner — zero live processes, zero quota. Licence
 * status is not proven by probing and is never cleared here; every
 * path still ends at the human approval gate (auto-publish OFF).
 */
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import nodePath from 'path';
import { FAMILY_EXTENSIONS, type SniffedFamily } from '../src/lib/contentSniff';
import { groundingTextSensitive } from '../src/lib/groundingPolicy';

export const FFPROBE_VERIFY_VERSION = 'ffprobe-verify-v1-2026-12-14-batch30';
/** Disclosed planning bounds — not measurements of any real file. */
export const FFPROBE_DEFAULT_TIMEOUT_MS = 10_000;
export const FFPROBE_MAX_OUTPUT_BYTES = 1_048_576; // 1 MiB of JSON is plenty
export const PROBE_MAX_DURATION_SEC = 4 * 3600;
export const PROBE_MAX_DIMENSION_PX = 7680;
export const PROBE_MIN_DIMENSION_PX = 16;
export const PROBE_MAX_FPS = 240;
export const PROBE_MAX_STREAMS = 32;
/** Batch 82 disclosed bounds. */
export const PROBE_MAX_SIZE_BYTES = 16 * 1024 * 1024 * 1024;
export const PROBE_CLOCK_SKEW_MS = 5 * 60_000;
export const PROBE_MAX_PATH_CHARS = 1024;
const DECLARED_KINDS = new Set(['video', 'image', 'audio']);
const CODEC_TYPES = new Set(['video', 'audio', 'subtitle', 'data', 'attachment']);
const INVISIBLE82 = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/u;

/**
 * Batch 82: a staged path must be a LOCAL path only — never a URL
 * or ffmpeg protocol (https:/pipe:/concat: would make ffprobe
 * fetch/read beyond the staged file), never a leading-dash option,
 * UNC share, control/bidi text, or guarantee/phone/secret-shaped
 * text. Windows drive paths (C:\\) are the one colon form allowed.
 */
export function isSafeLocalStagedPath(path: unknown): path is string {
  if (typeof path !== 'string' || !path || path.length > PROBE_MAX_PATH_CHARS) return false;
  if (path.trim() !== path || path.startsWith('-')) return false;
  if (path.startsWith('//') || path.startsWith('\\\\')) return false;
  if (INVISIBLE82.test(path)) return false;
  const isDrive = /^[A-Za-z]:[\\/]/.test(path);
  if (!isDrive && /^[A-Za-z][A-Za-z0-9+.-]*:/.test(path)) return false;
  // Long digit runs in paths are timestamps/ids, not phones (batch82 integration).
  if (groundingTextSensitive(path.replace(/(?<=[A-Za-z]-)\d{9,}/g, '0').replace(/\d{9,}(?=-[A-Za-z])/g, '0'))) return false;
  return true;
}

/**
 * Batch 86 owner fix (batch85 hunt): real confinement, not shape
 * alone. A staged file must resolve (symlinks included) inside
 * staged creator storage — the tree data/ dir or
 * ~/workspace/user/files, the batch85 videoLearning roots — and be
 * a non-empty regular file within maxBytes when given. Returns the
 * real path to hand to ffmpeg/ffprobe, or null (refused path is
 * never echoed). allowTmpStaging additionally admits os.tmpdir():
 * only for lanes whose own render staging lives there
 * (loudnessMeasure voice/premix temp files); a symlink escaping
 * any root is still refused.
 */
export function confinedStagedPath(
  filePath: unknown,
  opts: { allowTmpStaging?: boolean; maxBytes?: number } = {},
): string | null {
  try {
    if (!isSafeLocalStagedPath(filePath)) return null;
    const expanded = filePath === '~' || filePath.startsWith('~/')
      ? nodePath.join(process.env.HOME ?? '~', filePath.slice(1))
      : filePath;
    const real = fs.realpathSync(nodePath.resolve(expanded));
    const roots = [
      nodePath.resolve(process.cwd(), 'data'),
      nodePath.resolve(process.env.HOME ?? '', 'workspace', 'user', 'files'),
      ...(opts.allowTmpStaging ? [os.tmpdir()] : []),
    ].map((root) => {
      try { return fs.realpathSync(root); } catch { return root; }
    });
    if (!roots.some((root) => real.startsWith(root + nodePath.sep))) return null;
    const stat = fs.statSync(real);
    if (!stat.isFile() || stat.size <= 0) return null;
    if (opts.maxBytes !== undefined
      && (!Number.isFinite(opts.maxBytes) || stat.size > opts.maxBytes)) return null;
    return real;
  } catch {
    return null;
  }
}

/** measuredAt: normalised ISO; future-forged (2999) or corrupt /
 * sensitive clocks clamp to server time, disclosed by the caller. */
function safeMeasuredAt(raw: unknown): { iso: string; clamped: boolean } {
  const wall = Date.now();
  if (raw === undefined) return { iso: new Date(wall).toISOString(), clamped: false };
  if (typeof raw === 'string' && raw.length <= 64 && !groundingTextSensitive(raw)) {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms) && ms > 0 && ms <= wall + PROBE_CLOCK_SKEW_MS) {
      return { iso: new Date(ms).toISOString(), clamped: false };
    }
  }
  return { iso: new Date(wall).toISOString(), clamped: true };
}

export type DeclaredMediaKind = 'video' | 'image' | 'audio';
export type ProbeVerdict = 'verified' | 'blocked' | 'unmeasured';

export interface FfprobeRunResult { stdout: string; stderr?: string; exitCode?: number }
export type FfprobeRunner = (
  file: string,
  args: readonly string[],
  opts: { timeoutMs: number; maxOutputBytes: number },
) => Promise<FfprobeRunResult>;

/** Default runner: execFile arg array, no shell, timeout + output cap. */
export const defaultFfprobeRunner: FfprobeRunner = (file, args, opts) =>
  new Promise((resolve, reject) => {
    execFile(file, [...args], {
      timeout: opts.timeoutMs,
      maxBuffer: opts.maxOutputBytes,
      killSignal: 'SIGKILL',
      windowsHide: true,
      shell: false,
    }, (err, stdout, stderr) => {
      if (err && (err as NodeJS.ErrnoException).code === 'ENOENT') { reject(err); return; }
      if (err && (err as { killed?: boolean }).killed) {
        const e = new Error(`ffprobe timed out after ${opts.timeoutMs}ms`) as Error & { code?: string };
        e.code = 'FFPROBE_TIMEOUT'; reject(e); return;
      }
      const code = err ? ((err as { code?: number }).code ?? 1) : 0;
      resolve({ stdout: String(stdout ?? ''), stderr: String(stderr ?? ''), exitCode: typeof code === 'number' ? code : 1 });
    });
  });

/** Argument array only — the filename is one argv entry, never shell text. */
export function buildFfprobeArgs(stagedPath: string): string[] {
  if (!isSafeLocalStagedPath(stagedPath)) {
    throw new Error('ffprobe staged path is not a safe local path (withheld)');
  }
  return ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', stagedPath];
}

export interface ProbeStreamSummary {
  index: number; codecType: string; codecName: string;
  width: number | null; height: number | null;
  durationSec: number | null; fps: number | null;
  attachedPic: boolean; channels: number | null; sampleRate: number | null;
}
export interface ProbeSummary {
  container: string | null;
  durationSec: number | null;
  sizeBytes: number | null;
  streams: ProbeStreamSummary[];
  hasMotionVideo: boolean; hasAudio: boolean; hasImage: boolean;
  measuredAt: string; method: 'ffprobe-json';
  version: typeof FFPROBE_VERIFY_VERSION;
}
export interface FfprobeVerification {
  verdict: ProbeVerdict;
  /** True only when verdict === 'verified'. Unmeasured is never allowed-as-verified. */
  verified: boolean;
  blocks: string[]; warnings: string[];
  summary: ProbeSummary | null;
  disclosure: string;
  approvalRequired: true; autoPublish: false;
}

const VIDEO_CODECS = new Set(['h264', 'hevc', 'vp8', 'vp9', 'av1', 'mpeg4', 'mpeg2video', 'mjpeg', 'prores', 'dnxhd']);
const IMAGE_CODECS = new Set(['png', 'mjpeg', 'webp', 'gif', 'bmp', 'tiff', 'avif', 'heic', 'jpeg2000']);
const AUDIO_CODECS = new Set(['aac', 'mp3', 'opus', 'vorbis', 'flac', 'alac', 'ac3', 'eac3']);
const isPcm = (c: string) => c.startsWith('pcm_');

/** ffprobe format_name token -> sniffed families it may legitimately be. */
const CONTAINER_FAMILIES: Record<string, readonly SniffedFamily[]> = {
  mov: ['mp4', 'mov', 'heic'], mp4: ['mp4', 'mov'], m4a: ['mp4'], '3gp': ['mp4'], '3g2': ['mp4'],
  matroska: ['mkv', 'webm'], webm: ['webm', 'mkv'], avi: ['avi'], mpeg: ['mpeg'], mpegts: ['mpeg'],
  mp3: ['mp3'], wav: ['wav'], ogg: [], flac: [],
  image2: ['png', 'jpg', 'webp', 'gif'], png_pipe: ['png'], mjpeg: ['jpg'],
  webp_pipe: ['webp'], gif: ['gif'], heic: ['heic'], mj2: ['mp4', 'mov'],
  aac: [], bmp_pipe: ['png'], tiff_pipe: ['png'], avif: ['heic'], asf: [],
};
const EXT_FAMILY: Record<string, SniffedFamily> = {};
for (const [fam, exts] of Object.entries(FAMILY_EXTENSIONS)) {
  for (const e of exts) if (!(e in EXT_FAMILY)) EXT_FAMILY[e] = fam as SniffedFamily;
}

function num(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') { const n = Number(v); return Number.isFinite(n) ? n : null; }
  return null;
}
function parseFps(rate: unknown): number | null {
  if (typeof rate !== 'string') return null;
  const m = rate.match(/^(\d+)\/(\d+)$/);
  if (!m || Number(m[2]) === 0 || Number(m[1]) === 0) return null;
  const fps = Number(m[1]) / Number(m[2]);
  return Number.isFinite(fps) && fps > 0 ? Math.round(fps * 1000) / 1000 : null;
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Parse + bound ffprobe JSON. Throws named errors; never guesses. */
export function parseFfprobeJson(text: string, maxBytes = FFPROBE_MAX_OUTPUT_BYTES): Record<string, unknown> {
  if (typeof maxBytes !== 'number' || !Number.isInteger(maxBytes)
    || maxBytes <= 0 || maxBytes > 16 * 1024 * 1024) {
    throw new Error('ffprobe output cap is invalid (withheld)');
  }
  if (typeof text !== 'string' || text.trim() === '') throw new Error('ffprobe output empty');
  if (text.length > maxBytes || Buffer.byteLength(text, 'utf8') > maxBytes) {
    throw new Error(`ffprobe output exceeds ${maxBytes}-byte cap`);
  }
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error('ffprobe output is not valid JSON'); }
  if (!isObj(parsed)) throw new Error('ffprobe output is not a JSON object');
  return parsed;
}

export interface VerifyProbeInput {
  declaredKind: DeclaredMediaKind;
  filename?: string;
  sniffedFamily?: SniffedFamily | null;
  /** When true, a video without an audio stream blocks; when false it is expected silent. */
  expectAudio?: boolean;
  nowISO?: string;
}

/** Pure verification over an already-parsed ffprobe JSON object. */
export function verifyProbeJson(probe: unknown, input: VerifyProbeInput): FfprobeVerification {
  // Batch 82: getter-safe — a throwing probe/input accessor blocks
  // generically instead of throwing (and echoing) to the caller.
  try {
    return verifyProbeJsonInner(probe, input);
  } catch {
    const blocks = ['probe input is unreadable/corrupt (withheld)'];
    return {
      verdict: 'blocked', verified: false, blocks, warnings: [], summary: null,
      disclosure: `ffprobe BLOCKED: ${blocks[0]} Human approval gate applies; auto-publish OFF.`,
      approvalRequired: true, autoPublish: false,
    };
  }
}

function verifyProbeJsonInner(probe: unknown, input: VerifyProbeInput): FfprobeVerification {
  const blocks: string[] = []; const warnings: string[] = [];
  const done = (summary: ProbeSummary | null): FfprobeVerification => {
    const verdict: ProbeVerdict = blocks.length ? 'blocked' : summary ? 'verified' : 'unmeasured';
    return {
      verdict, verified: verdict === 'verified', blocks, warnings, summary,
      disclosure:
        (verdict === 'verified'
          ? `ffprobe verified: ${summary!.container} container, ${summary!.streams.length} stream(s), duration ${summary!.durationSec ?? 'n/a'}s. Decode-shape only — licence and content quality are not proven.`
          : verdict === 'blocked'
            ? `ffprobe BLOCKED: ${blocks.join('; ')}`
            : 'ffprobe unmeasured: media is not verified — do not spend generation quota or quote it as verified.') +
        ' Human approval gate applies; auto-publish OFF.',
      approvalRequired: true, autoPublish: false,
    };
  };
  // Batch 82: strict kind enum — an invalid/guarantee-shaped kind
  // previously fell through every kind check and VERIFIED.
  if (!input || typeof input !== 'object' || !DECLARED_KINDS.has(input.declaredKind)) {
    blocks.push('declared media kind is invalid (withheld)'); return done(null);
  }
  if (input.expectAudio !== undefined && typeof input.expectAudio !== 'boolean') {
    blocks.push('expectAudio flag is corrupt (withheld)'); return done(null);
  }
  if (input.filename !== undefined
    && (typeof input.filename !== 'string' || input.filename.length > 512
      || INVISIBLE82.test(input.filename)
      || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(input.filename)
      || groundingTextSensitive(input.filename.replace(/(?<=[A-Za-z]-)\d{9,}/g, '0').replace(/\d{9,}(?=-[A-Za-z])/g, '0')))) {
    blocks.push('claimed filename is invalid/screened (withheld)'); return done(null);
  }
  if (input.sniffedFamily !== undefined && input.sniffedFamily !== null
    && !(input.sniffedFamily in FAMILY_EXTENSIONS) && input.sniffedFamily !== 'unknown') {
    blocks.push('sniffed family is invalid (withheld)'); return done(null);
  }
  if (!isObj(probe)) { blocks.push('probe result is not an object (corrupt)'); return done(null); }
  const format = isObj(probe.format) ? probe.format : null;
  const rawStreams = Array.isArray(probe.streams) ? probe.streams : null;
  if (!format) blocks.push('probe has no format section (corrupt/truncated file)');
  if (!rawStreams || rawStreams.length === 0) blocks.push('probe has no streams (corrupt/truncated file)');
  if (rawStreams && rawStreams.length > PROBE_MAX_STREAMS) blocks.push(`${rawStreams.length} streams exceeds ${PROBE_MAX_STREAMS}-stream planning cap`);
  if (blocks.length) return done(null);

  const containerRaw = typeof format!.format_name === 'string' ? format!.format_name.toLowerCase() : '';
  const containerTokens = containerRaw.split(',').map((s) => s.trim()).filter(Boolean);
  const container = containerTokens[0] ?? null;
  if (!container) blocks.push('probe format_name missing (container unmeasured)');
  const durationSec = num(format!.duration);
  const sizeBytes = num(format!.size);
  if (sizeBytes !== null && (sizeBytes <= 0 || sizeBytes > PROBE_MAX_SIZE_BYTES)) {
    blocks.push('probe reports implausible file size (truncated/corrupt)');
  }
  if (input.declaredKind === 'image' && durationSec !== null
    && (durationSec < 0 || durationSec > PROBE_MAX_DURATION_SEC)) {
    blocks.push('probe duration is implausible for a declared image');
  }
  if (input.declaredKind !== 'image') {
    if (durationSec === null) blocks.push('probe duration missing/non-finite (corrupt/truncated)');
    else if (durationSec <= 0) blocks.push(`probe duration ${durationSec}s is not positive`);
    else if (durationSec > PROBE_MAX_DURATION_SEC) blocks.push(`probe duration ${durationSec}s exceeds ${PROBE_MAX_DURATION_SEC}s planning bound`);
  }

  // Container vs sniffed family / claimed extension: disagreement blocks.
  const allowedFamilies = new Set<SniffedFamily>();
  let containerKnown = false;
  for (const tok of containerTokens) {
    const fams = CONTAINER_FAMILIES[tok];
    if (fams) { containerKnown = true; fams.forEach((f) => allowedFamilies.add(f)); }
  }
  // Batch 82: unknown container fails closed (was verified with the
  // raw container echoed); raw container/codec text never echoes.
  if (container && (!containerKnown
    || containerTokens.some((tok) => !/^[a-z0-9_]+$/.test(tok) || !(tok in CONTAINER_FAMILIES)))) {
    blocks.push('probe container is not in the known-container table (withheld)');
  }
  if (input.sniffedFamily && input.sniffedFamily !== 'unknown' && containerKnown && !allowedFamilies.has(input.sniffedFamily)) {
    blocks.push('probe container disagrees with the sniffed family (renamed/corrupt)');
  }
  const ext = input.filename?.toLowerCase().match(/\.[a-z0-9]+$/)?.[0];
  if (ext && containerKnown && allowedFamilies.size > 0) {
    const extOk = [...allowedFamilies].some((f) => (FAMILY_EXTENSIONS[f as Exclude<SniffedFamily, 'unknown'>] ?? []).includes(ext));
    if (!extOk) blocks.push('probe container disagrees with the claimed extension (renamed/corrupt)');
  }

  const streams: ProbeStreamSummary[] = [];
  for (const [i, raw] of rawStreams!.entries()) {
    if (!isObj(raw)) { blocks.push(`stream ${i} is not an object (corrupt probe)`); continue; }
    const codecType = typeof raw.codec_type === 'string' ? raw.codec_type : '';
    const codecName = typeof raw.codec_name === 'string' ? raw.codec_name.toLowerCase() : '';
    if (!CODEC_TYPES.has(codecType) || !/^[a-z0-9_]+$/.test(codecName)) {
      blocks.push(`stream ${i} codec identity is invalid (withheld)`); continue;
    }
    const streamIndex = num(raw.index);
    if (streamIndex !== null && (!Number.isInteger(streamIndex) || streamIndex < 0 || streamIndex > 1024)) {
      blocks.push(`stream ${i} index is implausible (corrupt probe)`); continue;
    }
    const disp = isObj(raw.disposition) ? raw.disposition : {};
    const attachedPic = disp.attached_pic === 1 || disp.attached_pic === true;
    const width = num(raw.width); const height = num(raw.height);
    const sDur = num(raw.duration);
    const fps = parseFps(raw.avg_frame_rate) ?? parseFps(raw.r_frame_rate);
    if (codecType === 'video' && !attachedPic) {
      if (!VIDEO_CODECS.has(codecName) && !IMAGE_CODECS.has(codecName)) blocks.push(`video stream ${i} codec is not in the render-decodable allow-list (withheld)`);
      if (width === null || height === null || !Number.isInteger(width) || !Number.isInteger(height)
        || width < PROBE_MIN_DIMENSION_PX || height < PROBE_MIN_DIMENSION_PX
        || width > PROBE_MAX_DIMENSION_PX || height > PROBE_MAX_DIMENSION_PX) {
        blocks.push(`video stream ${i} dimensions ${width}x${height} missing/implausible (planning bound ${PROBE_MIN_DIMENSION_PX}..${PROBE_MAX_DIMENSION_PX}px)`);
      }
      if (fps !== null && fps > PROBE_MAX_FPS) blocks.push(`video stream ${i} fps exceeds ${PROBE_MAX_FPS} planning bound`);
      if (input.declaredKind === 'video') {
        if (fps === null) warnings.push(`video stream ${i} fps unmeasured (avg/r_frame_rate absent or 0/0)`);
        const frames = num(raw.nb_frames);
        if (frames !== null && (!Number.isInteger(frames) || frames <= 1)) {
          blocks.push(`video stream ${i} frame count is implausible/still — still image passed off as motion`);
        }
      }
    }
    if (codecType === 'audio') {
      if (!AUDIO_CODECS.has(codecName) && !isPcm(codecName)) blocks.push(`audio stream ${i} codec is not in the decodable allow-list (withheld)`);
      const ch = num(raw.channels); const sr = num(raw.sample_rate);
      if (ch === null || !Number.isInteger(ch) || ch < 1 || ch > 8) blocks.push(`audio stream ${i} channels implausible`);
      if (sr === null || !Number.isInteger(sr) || sr < 8000 || sr > 192000) blocks.push(`audio stream ${i} sample_rate implausible`);
    }
    if (sDur !== null && (sDur < 0 || sDur > PROBE_MAX_DURATION_SEC)) {
      blocks.push(`stream ${i} duration is implausible (corrupt probe)`);
    }
    if (sDur !== null && durationSec !== null && sDur > durationSec + 2) {
      blocks.push(`stream ${i} duration exceeds container duration (truncated/inconsistent)`);
    }
    // Non-audio streams carry no channels/sampleRate in the summary;
    // implausible values there are corrupt-probe evidence, not data.
    const rawChannels = num(raw.channels); const rawSampleRate = num(raw.sample_rate);
    if (codecType !== 'audio' && ((rawChannels !== null && (rawChannels < 0 || rawChannels > 8))
      || (rawSampleRate !== null && (rawSampleRate < 0 || rawSampleRate > 192000)))) {
      blocks.push(`stream ${i} audio fields are implausible (corrupt probe)`);
    }
    streams.push({
      index: streamIndex ?? i, codecType, codecName, width, height,
      durationSec: sDur, fps, attachedPic,
      channels: codecType === 'audio' ? num(raw.channels) : null,
      sampleRate: codecType === 'audio' ? num(raw.sample_rate) : null,
    });
  }

  // Batch 82 kind/motion consistency: motion = non-attached video
  // stream with a motion codec. A still-image codec (png/webp/…)
  // is not motion for declared video, and a motion codec is not
  // an image for declared image (both previously verified).
  // mjpeg is both a still (JPEG) and a motion codec: it counts as
  // motion only with a >1s stream/container duration.
  const motion = streams.filter((s) => s.codecType === 'video' && !s.attachedPic
    && VIDEO_CODECS.has(s.codecName)
    && (s.codecName !== 'mjpeg' || (s.durationSec ?? durationSec ?? 0) > 1));
  const imageStreams = streams.filter((s) => s.codecType === 'video' && (s.attachedPic || IMAGE_CODECS.has(s.codecName)));
  const audio = streams.filter((s) => s.codecType === 'audio');
  if (input.declaredKind === 'video' && motion.length === 0) {
    blocks.push(audio.length || imageStreams.length
      ? 'declared video but probe has no motion video stream (attached-pic/audio only — passed off as video)'
      : 'declared video but probe has no video stream');
  }
  if (input.declaredKind === 'audio' && audio.length === 0) blocks.push('declared audio but probe has no audio stream');
  if (input.declaredKind === 'audio' && motion.length > 0) blocks.push('declared audio but probe carries a motion video stream (mismatched kind)');
  if (input.declaredKind === 'image' && motion.length > 0) {
    blocks.push('declared image but probe carries a motion video stream (mismatched kind)');
  }
  if (input.declaredKind === 'image' && audio.length > 0) {
    blocks.push('declared image but probe carries an audio stream (mismatched kind)');
  }
  if (input.declaredKind === 'image' && imageStreams.length === 0) blocks.push('declared image but probe has no image stream');
  if (input.declaredKind === 'video') {
    if (input.expectAudio === true && audio.length === 0) blocks.push('expected audio but probe has no audio stream');
    else if (input.expectAudio === undefined && audio.length === 0) warnings.push('no audio stream in probed video — silent source; confirm that is intended');
    else if (input.expectAudio === false && audio.length > 0) warnings.push('audio stream present although silent source was declared');
  }
  if (blocks.length) return done(null);
  const measured = safeMeasuredAt(input.nowISO);
  if (measured.clamped) {
    warnings.push('probe clock was future-forged/corrupt — measuredAt clamped to server time (disclosed)');
  }
  return done({
    container, durationSec, sizeBytes, streams,
    hasMotionVideo: motion.length > 0, hasAudio: audio.length > 0, hasImage: imageStreams.length > 0,
    measuredAt: measured.iso, method: 'ffprobe-json', version: FFPROBE_VERIFY_VERSION,
  });
}

/**
 * Run ffprobe (injected runner) on a staged file and verify.
 * Missing binary / timeout / oversized or unparseable output reads
 * UNMEASURED by name; a non-zero ffprobe exit (undecodable file)
 * BLOCKS. Never throws for media problems.
 */
export async function verifyStagedMediaWithFfprobe(input: VerifyProbeInput & {
  stagedPath: string;
  runner?: FfprobeRunner;
  ffprobePath?: string;
  timeoutMs?: number;
  maxOutputBytes?: number;
}): Promise<FfprobeVerification> {
  const unmeasured = (reason: string): FfprobeVerification => ({
    verdict: 'unmeasured', verified: false, blocks: [], warnings: [reason], summary: null,
    disclosure: `ffprobe unmeasured: ${reason}. Media is NOT verified — do not spend generation quota or quote it as verified. Human approval gate applies; auto-publish OFF.`,
    approvalRequired: true, autoPublish: false,
  });
  // Batch 82: getter-safe reads; staged path is local-only and
  // screened BEFORE the runner (an https stagedPath previously
  // reached ffprobe verbatim); ffprobePath likewise local/screened.
  let path: unknown; let ffprobePath: unknown; let rawTimeout: unknown;
  let rawMax: unknown; let injectedRunner: unknown;
  try {
    path = input?.stagedPath; ffprobePath = input?.ffprobePath;
    rawTimeout = input?.timeoutMs; rawMax = input?.maxOutputBytes;
    injectedRunner = input?.runner;
  } catch { return unmeasured('staged probe input is unreadable (withheld)'); }
  if (!isSafeLocalStagedPath(path)) {
    return unmeasured('staged path is not a safe local path — URL/protocol/option/screened paths refused before ffprobe (withheld)');
  }
  if (ffprobePath !== undefined && !isSafeLocalStagedPath(ffprobePath)) {
    return unmeasured('ffprobe binary path is not a safe local path (withheld)');
  }
  const timeoutMs = rawTimeout ?? FFPROBE_DEFAULT_TIMEOUT_MS;
  const maxOutputBytes = rawMax ?? FFPROBE_MAX_OUTPUT_BYTES;
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 120_000) {
    return unmeasured('timeout outside planning bound (withheld)');
  }
  if (typeof maxOutputBytes !== 'number' || !Number.isInteger(maxOutputBytes)
    || maxOutputBytes <= 0 || maxOutputBytes > 16 * 1024 * 1024) {
    return unmeasured('output cap invalid (withheld)');
  }
  if (injectedRunner !== undefined && typeof injectedRunner !== 'function') {
    return unmeasured('ffprobe runner is corrupt (withheld)');
  }
  const runner = (injectedRunner as FfprobeRunner | undefined) ?? defaultFfprobeRunner;
  let result: FfprobeRunResult;
  try {
    result = await Promise.race([
      runner((ffprobePath as string | undefined) ?? 'ffprobe', buildFfprobeArgs(path), { timeoutMs, maxOutputBytes }),
      new Promise<never>((_, reject) => setTimeout(() => {
        const e = new Error(`ffprobe timed out after ${timeoutMs}ms`) as Error & { code?: string };
        e.code = 'FFPROBE_TIMEOUT'; reject(e);
      }, timeoutMs)),
    ]);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') return unmeasured('ffprobe binary not found (missing ffprobe) — install/bundle ffprobe to verify media');
    if (code === 'FFPROBE_TIMEOUT') return unmeasured(`ffprobe timed out after ${timeoutMs}ms`);
    // Runner error text is never echoed (guarantee/phone/Bearer).
    return unmeasured('ffprobe runner failed (detail withheld)');
  }
  let stdout: unknown; let exitCode: unknown;
  try { stdout = result?.stdout; exitCode = result?.exitCode; }
  catch { return unmeasured('ffprobe runner result is unreadable (withheld)'); }
  if (typeof stdout !== 'string') return unmeasured('ffprobe runner returned no stdout');
  result = { stdout, exitCode: typeof exitCode === 'number' ? exitCode : undefined };
  if (Buffer.byteLength(result.stdout, 'utf8') > maxOutputBytes) {
    return { ...unmeasured(`ffprobe output exceeds ${maxOutputBytes}-byte cap`), verdict: 'blocked',
      blocks: [`ffprobe output exceeds ${maxOutputBytes}-byte cap (untrusted/corrupt)`], warnings: [] };
  }
  if (result.exitCode !== undefined && result.exitCode !== 0) {
    // stderr is never echoed (guarantee/phone/Bearer screen).
    return { verdict: 'blocked', verified: false,
      blocks: ['ffprobe exited non-zero — file does not probe as decodable media (detail withheld)'],
      warnings: [], summary: null,
      disclosure: 'ffprobe BLOCKED: undecodable/corrupt media. Human approval gate applies; auto-publish OFF.',
      approvalRequired: true, autoPublish: false };
  }
  let probe: Record<string, unknown>;
  try { probe = parseFfprobeJson(result.stdout, maxOutputBytes); }
  catch { return unmeasured('ffprobe output unparseable (detail withheld)'); }
  return verifyProbeJson(probe, input);
}

/**
 * Sanitize a persisted probe summary on load; malformed -> null
 * (unmeasured). Batch 82: strict bounds/screening, and
 * hasMotionVideo is never minted here (verified probe only).
 */
export function sanitizeProbeSummary(raw: unknown): ProbeSummary | null {
  // Batch 82: getter-safe, strict shape/bounds, future-forged
  // measuredAt rejected, screened/unknown container or codec
  // rejected whole, and hasMotionVideo is NEVER minted here —
  // only a verified probe (verifyProbeJson) sets it. Consumers
  // that recompute from a sidecar must derive motion from the
  // stream list themselves (batch31ProbeWiring does).
  try {
    if (!isObj(raw) || raw.method !== 'ffprobe-json' || raw.version !== FFPROBE_VERIFY_VERSION) return null;
    if (typeof raw.measuredAt !== 'string' || raw.measuredAt.length > 64
      || groundingTextSensitive(raw.measuredAt)) return null;
    const measuredMs = Date.parse(raw.measuredAt);
    if (!Number.isFinite(measuredMs) || measuredMs <= 0
      || measuredMs > Date.now() + PROBE_CLOCK_SKEW_MS) return null;
    if (typeof raw.container !== 'string' || raw.container.length > 128) return null;
    const container = raw.container.toLowerCase();
    const tokens = container.split(',').map((s) => s.trim()).filter(Boolean);
    if (!tokens.length || tokens.some((tok) => !/^[a-z0-9_]+$/.test(tok) || !(tok in CONTAINER_FAMILIES))) {
      return null;
    }
    const durationSec = num(raw.durationSec);
    if (raw.durationSec !== null && raw.durationSec !== undefined && durationSec === null) return null;
    if (durationSec !== null && (durationSec < 0 || durationSec > PROBE_MAX_DURATION_SEC)) return null;
    const sizeBytes = num(raw.sizeBytes);
    if (raw.sizeBytes !== null && raw.sizeBytes !== undefined && sizeBytes === null) return null;
    if (sizeBytes !== null && (sizeBytes <= 0 || sizeBytes > PROBE_MAX_SIZE_BYTES)) return null;
    if (!Array.isArray(raw.streams) || raw.streams.length === 0 || raw.streams.length > PROBE_MAX_STREAMS) return null;
    const streams: ProbeStreamSummary[] = [];
    for (const s of raw.streams) {
      if (!isObj(s) || typeof s.codecType !== 'string' || !CODEC_TYPES.has(s.codecType)
        || typeof s.codecName !== 'string' || !/^[a-z0-9_]+$/.test(s.codecName.toLowerCase())) return null;
      const codecName = s.codecName.toLowerCase();
      if (s.codecType === 'video' && !VIDEO_CODECS.has(codecName) && !IMAGE_CODECS.has(codecName)) return null;
      if (s.codecType === 'audio' && !AUDIO_CODECS.has(codecName) && !isPcm(codecName)) return null;
      const index = num(s.index);
      if (index === null || !Number.isInteger(index) || index < 0 || index > 1024) return null;
      const width = num(s.width); const height = num(s.height); const fps = num(s.fps);
      const sDur = num(s.durationSec);
      const channels = num(s.channels); const sampleRate = num(s.sampleRate);
      if ((width !== null && (!Number.isInteger(width) || width < 1 || width > PROBE_MAX_DIMENSION_PX))
        || (height !== null && (!Number.isInteger(height) || height < 1 || height > PROBE_MAX_DIMENSION_PX))
        || (fps !== null && (fps <= 0 || fps > PROBE_MAX_FPS))
        || (sDur !== null && (sDur < 0 || sDur > PROBE_MAX_DURATION_SEC))
        || (channels !== null && (!Number.isInteger(channels) || channels < 0 || channels > 8))
        || (sampleRate !== null && (!Number.isInteger(sampleRate) || sampleRate < 0 || sampleRate > 192000))) return null;
      if (s.codecType === 'audio' && (channels === null || channels < 1
        || sampleRate === null || sampleRate < 8000)) return null;
      streams.push({
        index, codecType: s.codecType, codecName,
        width, height, durationSec: sDur, fps,
        attachedPic: s.attachedPic === true,
        channels: s.codecType === 'audio' ? channels : null,
        sampleRate: s.codecType === 'audio' ? sampleRate : null,
      });
    }
    return {
      container: tokens[0], durationSec, sizeBytes, streams,
      // Never minted by sanitize (batch82): verified probe only.
      hasMotionVideo: false,
      hasAudio: streams.some((s) => s.codecType === 'audio'),
      hasImage: streams.some((s) => s.codecType === 'video' && (s.attachedPic || IMAGE_CODECS.has(s.codecName))),
      measuredAt: new Date(measuredMs).toISOString(),
      method: 'ffprobe-json', version: FFPROBE_VERIFY_VERSION,
    };
  } catch {
    return null;
  }
}
