/**
 * Desktop local-file allowlist (pure logic).
 *
 * Security rule: the renderer may only ask the main process to probe /
 * extract / reveal files the user picked in the native open dialog.
 * Arbitrary paths coming from web content are rejected. Entries expire
 * so a stale renderer cannot reuse paths forever.
 */
import path from 'node:path';

export const ALLOWLIST_TTL_MS = 8 * 60 * 60 * 1000; // one working day

export function normalizeLocalPath(p: string, platform: string = process.platform): string {
  const impl = platform === 'win32' ? path.win32 : path.posix;
  const resolved = impl.resolve(p);
  return platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isAbsoluteLocalPath(p: string, platform: string): boolean {
  return (platform === 'win32' ? path.win32 : path.posix).isAbsolute(p);
}

/** Hard cap so a long session cannot grow the allowlist without bound. */
export const ALLOWLIST_MAX_ENTRIES = 256;

export class DesktopPathAllowlist {
  private entries = new Map<string, number>();

  constructor(
    private ttlMs: number = ALLOWLIST_TTL_MS,
    private platform: string = process.platform,
  ) {}

  add(p: string, now: number = Date.now()): string {
    if (!p || typeof p !== 'string' || p.includes('\0') || !isAbsoluteLocalPath(p, this.platform)) {
      throw new Error('That file path is not usable. Use \u201cOpen local video\u201d and pick the file again.');
    }
    this.prune(now);
    const key = normalizeLocalPath(p, this.platform);
    this.entries.delete(key); // refresh insertion order for eviction
    this.entries.set(key, now + this.ttlMs);
    while (this.entries.size > ALLOWLIST_MAX_ENTRIES) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
    return key;
  }

  private prune(now: number): void {
    for (const [key, expiry] of this.entries) {
      if (now > expiry) this.entries.delete(key);
    }
  }

  has(p: string, now: number = Date.now()): boolean {
    // Relative paths are never dialog-chosen; resolving them against
    // the main process cwd would let web content guess its way in.
    if (!p || typeof p !== 'string' || p.includes('\0') || !isAbsoluteLocalPath(p, this.platform)) {
      return false;
    }
    const key = normalizeLocalPath(p, this.platform);
    const expiry = this.entries.get(key);
    if (expiry === undefined) return false;
    if (now > expiry) {
      this.entries.delete(key);
      return false;
    }
    return true;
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

/** Validate a segment extraction request against probed duration. */
export function validateSegment(
  req: SegmentRequest,
  durationSec: number | null,
): { ok: boolean; error?: string; lengthSec?: number } {
  const { startSec, endSec } = req;
  if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || startSec < 0 || endSec <= startSec) {
    return { ok: false, error: 'Pick a segment where the end is after the start.' };
  }
  if (endSec - startSec > MAX_SEGMENT_SEC) {
    return {
      ok: false,
      error: `That segment is longer than ${MAX_SEGMENT_SEC / 60} minutes. Pick a shorter segment for a reel.`,
    };
  }
  if (durationSec !== null && Number.isFinite(durationSec) && endSec > durationSec + 0.5) {
    return {
      ok: false,
      error: `That segment ends at ${endSec}s but the video is only ${Math.round(durationSec)}s long.`,
    };
  }
  return { ok: true, lengthSec: endSec - startSec };
}
