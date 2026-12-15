/**
 * Desktop local-file allowlist (pure logic).
 *
 * Security rule: the renderer may only ask the main process to probe /
 * extract / reveal files the user picked in the native open dialog.
 * Arbitrary paths coming from web content are rejected. Entries expire
 * so a stale renderer cannot reuse paths forever.
 *
 * Batch 87 owner fixes (batch86 hunt): ttlMs must be finite in
 * (0, ALLOWLIST_TTL_MS] and every clock finite/sane — has() was
 * true for now=NaN/-Infinity/0, a forged 2999 add() never expired,
 * and NaN/Infinity ttlMs made entries permanent. add()/has()
 * refuse UNC/device paths, NTFS ADS colons, trailing dot/space
 * names, over-long and guarantee/phone paths. validateSegment
 * requires a finite probed duration and bounds startSec by it.
 * Throwing getters fail closed with no input echo.
 */
import path from 'node:path';

export const ALLOWLIST_TTL_MS = 8 * 60 * 60 * 1000; // one working day

const MIN_CLOCK_MS = Date.UTC(2020, 0, 1);
const CLOCK_SKEW_MS = 5 * 60 * 1000;
const MAX_PATH_CHARS = 4096;
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/u;
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0xff10];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });

/** A clock reading this process can trust: finite, not before
 * 2020, not forged into the future beyond a small skew. */
function saneClock(now: unknown): now is number {
  return typeof now === 'number' && Number.isFinite(now)
    && now >= MIN_CLOCK_MS && now <= Date.now() + CLOCK_SKEW_MS;
}

export function normalizeLocalPath(p: string, platform: string = process.platform): string {
  const impl = platform === 'win32' ? path.win32 : path.posix;
  const resolved = impl.resolve(p);
  return platform === 'win32' ? resolved.toLowerCase() : resolved;
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

/**
 * A dialog-chosen local file path shape. Refuses UNC/network and
 * device paths (\\server\share, \\.\, \\?\), NTFS alternate data
 * streams (movie.mp4:evil), trailing dot/space segments (Windows
 * strips them, so add-then-has used to miss), reserved device
 * names, over-long paths, invisible/bidi text, and
 * guarantee/phone paths. The path itself is never echoed.
 */
function usableLocalPath(p: unknown, platform: string): p is string {
  if (typeof p !== 'string' || !p || p.length > MAX_PATH_CHARS) return false;
  if (INVISIBLE.test(p)) return false;
  // Guarantee/phone paths refuse; >=13-digit runs are epoch-ms /
  // datetime stamps (the desktop export filename embeds
  // Date.now()), not phone numbers, so they are stripped first.
  const digitScreen = foldDigits(p).replace(/\d{13,}/g, '0');
  if (/\bguarantee[ds]?\b|guar[a4]nteed|gu[a4]r[a4]ntee/i.test(p)
    || /\d{9,}/.test(digitScreen)) return false;
  // UNC / device namespaces on every platform spelling.
  if (/^[\\/]{2}/.test(p)) return false;
  const segments = p.split(/[\\/]+/).filter((s) => s !== '');
  if (!segments.length) return false;
  const last = segments[segments.length - 1];
  if (/[. ]$/.test(last)) return false;
  if (platform === 'win32') {
    // Drive-absolute only: C:\... (no C:relative, no \root-relative).
    if (!/^[A-Za-z]:[\\/]/.test(p)) return false;
    // ADS colon: only the drive colon may appear.
    if (p.slice(2).includes(':')) return false;
    if (/[<>"|?*]/.test(p)) return false;
    for (const seg of segments) {
      if (/[. ]$/.test(seg) || WINDOWS_RESERVED.test(seg)) return false;
    }
    return true;
  }
  // POSIX absolute only; backslash is a filename character there,
  // but a leading \\ was already refused as a UNC spelling.
  return p.startsWith('/');
}

/** Hard cap so a long session cannot grow the allowlist without bound. */
export const ALLOWLIST_MAX_ENTRIES = 256;

interface AllowlistEntry { addedAt: number; expiresAt: number }

export class DesktopPathAllowlist {
  private entries = new Map<string, AllowlistEntry>();
  private readonly ttlMs: number;
  private readonly platform: string;

  constructor(
    ttlMs: number = ALLOWLIST_TTL_MS,
    platform: string = process.platform,
  ) {
    // Batch 87: an unbounded/NaN ttl made entries permanent.
    if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs)
      || ttlMs <= 0 || ttlMs > ALLOWLIST_TTL_MS) {
      throw new Error('That allowlist lifetime is not usable (withheld).');
    }
    this.ttlMs = ttlMs;
    this.platform = platform === 'win32' ? 'win32'
      : platform === 'darwin' ? 'darwin' : 'linux';
  }

  add(p: string, now: number = Date.now()): string {
    if (!usableLocalPath(p, this.platform) || !saneClock(now)) {
      throw new Error('That file path is not usable. Use \u201cOpen local video\u201d and pick the file again.');
    }
    this.prune(now);
    const key = normalizeLocalPath(p, this.platform);
    this.entries.delete(key); // refresh insertion order for eviction
    this.entries.set(key, { addedAt: now, expiresAt: now + this.ttlMs });
    while (this.entries.size > ALLOWLIST_MAX_ENTRIES) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
    return key;
  }

  private prune(now: number): void {
    for (const [key, entry] of this.entries) {
      if (now >= entry.expiresAt) this.entries.delete(key);
    }
  }

  has(p: string, now: number = Date.now()): boolean {
    try {
      // Relative paths are never dialog-chosen; resolving them against
      // the main process cwd would let web content guess its way in.
      // Batch 87: NaN/-Infinity/0/forged-future clocks never match,
      // and a clock before the entry was added does not match either.
      if (!usableLocalPath(p, this.platform) || !saneClock(now)) return false;
      const key = normalizeLocalPath(p, this.platform);
      const entry = this.entries.get(key);
      if (!entry) return false;
      if (now < entry.addedAt || now >= entry.expiresAt) {
        if (now >= entry.expiresAt) this.entries.delete(key);
        return false;
      }
      return true;
    } catch { return false; }
  }

  /** Throws a plain-language error when the path was not dialog-chosen. */
  assertAllowed(p: string, now: number = Date.now()): void {
    if (!this.has(p, now)) {
      throw new Error(
        'That file was not chosen in the desktop file picker, so ProofCut will not open it. Use “Open local video” and pick the file again.',
      );
    }
  }

  get size(): number {
    return this.entries.size;
  }
}

/** Longest desktop extract; bounds disk-fill / runaway encodes. */
export const MAX_SEGMENT_SEC = 600;

export interface SegmentRequest {
  startSec: number;
  endSec: number;
}

/**
 * Validate a segment extraction request against probed duration.
 * Batch 87: a finite probed duration is required (null/NaN used
 * to skip the bound, so startSec 1e12 passed) and startSec must
 * lie inside it. Errors are generic — request values are never
 * echoed. Throwing getters fail closed.
 */
export function validateSegment(
  req: SegmentRequest,
  durationSec: number | null,
): { ok: boolean; error?: string; lengthSec?: number } {
  try {
    const startSec = req?.startSec;
    const endSec = req?.endSec;
    if (typeof durationSec !== 'number' || !Number.isFinite(durationSec)
      || durationSec <= 0 || durationSec > 86_400) {
      return {
        ok: false,
        error: 'ProofCut could not measure that video, so it will not extract a segment from it. Pick the file again.',
      };
    }
    if (typeof startSec !== 'number' || typeof endSec !== 'number'
      || !Number.isFinite(startSec) || !Number.isFinite(endSec)
      || startSec < 0 || endSec <= startSec || startSec >= durationSec) {
      return { ok: false, error: 'Pick a segment where the end is after the start.' };
    }
    if (endSec - startSec > MAX_SEGMENT_SEC) {
      return {
        ok: false,
        error: `That segment is longer than ${MAX_SEGMENT_SEC / 60} minutes. Pick a shorter segment for a reel.`,
      };
    }
    if (endSec > durationSec + 0.5) {
      return {
        ok: false,
        error: 'That segment ends after the video ends. Pick an earlier end point.',
      };
    }
    return { ok: true, lengthSec: endSec - startSec };
  } catch {
    return { ok: false, error: 'Pick a segment where the end is after the start.' };
  }
}
