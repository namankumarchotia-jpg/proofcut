/**
 * Pure guards for the Electron main process (batch 88 owner
 * fixes, batch87 hunt item 1): handshake response byte cap,
 * IPC rate-limit decisions, picked-file extension/size screening,
 * and ffprobe output screening (finite bounded duration and
 * dimensions, screened codec names — never NaN/Infinity or
 * verbatim corrupt strings). Kept pure so they are unit-tested
 * without Electron; main.ts wires them into the real handlers.
 *
 * Batch 93 owner fixes (batch92 hunt item 4): ipcRateLimited
 * fails closed (limited) on non-finite/non-positive intervals
 * and out-of-sane-clock timestamps; pickedFileAcceptable
 * screens guarantee/phone names, traversal spellings and
 * double-extension payload names; screenProbeOutput accepts
 * only canonical decimal ffprobe durations (hex/scientific
 * strings are corrupt, never measured seconds).
 */

/** Handshake proof JSON is tiny; anything larger is a squatter. */
export const MAX_HANDSHAKE_BYTES = 65_536;

/** One extract at a time: parallel ffmpeg runs are refused. */
export const MAX_CONCURRENT_EXTRACTS = 1;

/** Manual update checks / open dialogs cannot be spammed. */
export const UPDATE_CHECK_IPC_MIN_INTERVAL_MS = 30_000;
export const OPEN_DIALOG_MIN_INTERVAL_MS = 1_000;

/** Picked local files: generous for creator footage, still bounded. */
export const MAX_PICKED_FILE_BYTES = 8 * 1024 ** 3;

export const PICKED_VIDEO_EXTENSIONS: readonly string[] = Object.freeze([
  'mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', '3gp', 'mpg', 'mpeg',
]);
export const PICKED_IMAGE_EXTENSIONS: readonly string[] = Object.freeze([
  'png', 'jpg', 'jpeg', 'webp', 'heic', 'heif',
]);

const CLOCK_MIN_MS = Date.UTC(2020, 0, 1);
const MAX_RATE_INTERVAL_MS = 3_600_000;
const saneClockMs = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)
  && v >= CLOCK_MIN_MS && v <= Date.now() + 5 * 60_000;

/**
 * True when an IPC action is inside its rate-limit window.
 * Fail-closed: a corrupt interval or clock reads limited,
 * never not-limited (batch93).
 */
export function ipcRateLimited(
  lastAtMs: number | null,
  nowMs: number,
  minIntervalMs: number,
): boolean {
  if (typeof minIntervalMs !== 'number' || !Number.isFinite(minIntervalMs)
    || minIntervalMs <= 0 || minIntervalMs > MAX_RATE_INTERVAL_MS) return true;
  if (!saneClockMs(nowMs)) return true;
  if (lastAtMs === null) return false;
  if (!saneClockMs(lastAtMs)) return true;
  if (nowMs < lastAtMs) return true;
  return nowMs - lastAtMs < minIntervalMs;
}

const CLAIM_SQUASHED =
  /guarantee|rightscleared|allrightsclear|fullycleared|commercialuseallowed|licencecleared|licensecleared|clearancegranted/;
const INVISIBLE_NAME =
  /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
/** Guarantee/clearance/phone/credential name screen (batch93). */
function pickedNameUnsafe(name: string): boolean {
  const squashed = name.normalize('NFKC').toLowerCase()
    .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
    .replace(/[^a-z]/g, '');
  if (CLAIM_SQUASHED.test(squashed)) return true;
  if (/\b(secret|token|password|passwd|api[_-]?key)\s*[:=]/i.test(name)) return true;
  return (name.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}
/** Inner extensions that make a double-extension name a payload. */
const DANGEROUS_INNER_EXTENSIONS = new Set([
  'exe', 'dll', 'bat', 'cmd', 'sh', 'ps1', 'msi', 'com', 'scr',
  'jar', 'js', 'vbs', 'app', 'dmg', 'pkg', 'deb', 'rpm',
]);

/** Extension + size re-check after the native dialog returns. */
export function pickedFileAcceptable(name: unknown, sizeBytes: unknown): boolean {
  try {
    if (typeof name !== 'string' || !name || name.length > 255) return false;
    if (typeof sizeBytes !== 'number' || !Number.isInteger(sizeBytes)
      || sizeBytes <= 0 || sizeBytes > MAX_PICKED_FILE_BYTES) return false;
    // Basename only: no separators, traversal, ADS colon,
    // trailing dot/space or invisible text (batch93) — the
    // caller's basename is no longer the only barrier.
    if (/[/\\:]/.test(name) || INVISIBLE_NAME.test(name)
      || /[.\s]$/.test(name) || pickedNameUnsafe(name)) return false;
    const dot = name.lastIndexOf('.');
    if (dot <= 0 || dot === name.length - 1) return false;
    const ext = name.slice(dot + 1).toLowerCase();
    if (!PICKED_VIDEO_EXTENSIONS.includes(ext)
      && !PICKED_IMAGE_EXTENSIONS.includes(ext)) return false;
    // Double-extension payload names (x.exe.mp4) refused; plain
    // dotted creator names (my.video.mp4) stay acceptable.
    const stem = name.slice(0, dot);
    const innerDot = stem.lastIndexOf('.');
    if (innerDot > 0 && DANGEROUS_INNER_EXTENSIONS
      .has(stem.slice(innerDot + 1).toLowerCase())) return false;
    return true;
  } catch {
    return false;
  }
}

export interface ScreenedProbe {
  durationSec: number | null;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  hasAudio: boolean;
}

const CODEC_NAME = /^[a-z0-9_]{1,40}$/;
const MAX_PROBE_STREAMS = 64;
const MAX_PROBE_DIMENSION = 16_384;
const MAX_PROBE_DURATION_SEC = 86_400;

function screenedDimension(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value)
    && value >= 1 && value <= MAX_PROBE_DIMENSION ? value : null;
}

/**
 * Screen parsed ffprobe JSON. Corrupt values become null (the
 * caller then refuses extraction honestly) instead of flowing
 * into the renderer as NaN/Infinity/unbounded facts.
 */
export function screenProbeOutput(data: unknown): ScreenedProbe {
  const empty: ScreenedProbe = {
    durationSec: null, width: null, height: null,
    videoCodec: null, hasAudio: false,
  };
  try {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return empty;
    const rec = data as Record<string, unknown>;
    const format = rec.format;
    let durationSec: number | null = null;
    if (format && typeof format === 'object' && !Array.isArray(format)) {
      const raw = (format as Record<string, unknown>).duration;
      // Canonical decimal only (batch93): ffprobe prints plain
      // decimals; hex/scientific/padded strings are corrupt.
      const parsed = typeof raw === 'string'
        && /^(0|[1-9]\d{0,4})(\.\d{1,6})?$/.test(raw)
        ? Number(raw)
        : typeof raw === 'number' ? raw : NaN;
      if (Number.isFinite(parsed) && parsed > 0
        && parsed <= MAX_PROBE_DURATION_SEC) {
        durationSec = parsed;
      }
    }
    const streamsRaw = rec.streams;
    if (!Array.isArray(streamsRaw) || streamsRaw.length > MAX_PROBE_STREAMS) {
      return { ...empty, durationSec };
    }
    let video: Record<string, unknown> | null = null;
    let hasAudio = false;
    for (const stream of streamsRaw) {
      if (!stream || typeof stream !== 'object' || Array.isArray(stream)) continue;
      const s = stream as Record<string, unknown>;
      if (s.codec_type === 'video' && !video) video = s;
      if (s.codec_type === 'audio') hasAudio = true;
    }
    const codec = video?.codec_name;
    return {
      durationSec,
      width: screenedDimension(video?.width),
      height: screenedDimension(video?.height),
      videoCodec: typeof codec === 'string' && CODEC_NAME.test(codec)
        && !CLAIM_SQUASHED.test(codec.replace(/_/g, '')) ? codec : null,
      hasAudio,
    };
  } catch {
    return empty;
  }
}

/** Screened one-line log detail: error code/name only, never raw. */
export function screenedErrorDetail(err: unknown): string {
  try {
    const code = (err as NodeJS.ErrnoException | null)?.code;
    if (typeof code === 'string' && /^[A-Z0-9_]{1,32}$/.test(code)) return code;
    if (err instanceof Error && /^[A-Za-z]{1,32}$/.test(err.name)) return err.name;
    return 'unknown error';
  } catch {
    return 'unknown error';
  }
}
