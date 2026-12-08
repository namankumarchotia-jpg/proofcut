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
  const resolved = path.resolve(p);
  return platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export class DesktopPathAllowlist {
  private entries = new Map<string, number>();

  constructor(private ttlMs: number = ALLOWLIST_TTL_MS) {}

  add(p: string, now: number = Date.now()): string {
    const key = normalizeLocalPath(p);
    this.entries.set(key, now + this.ttlMs);
    return key;
  }

  has(p: string, now: number = Date.now()): boolean {
    if (!p || typeof p !== 'string') return false;
    const key = normalizeLocalPath(p);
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
  if (durationSec !== null && Number.isFinite(durationSec) && endSec > durationSec + 0.5) {
    return {
      ok: false,
      error: `That segment ends at ${endSec}s but the video is only ${Math.round(durationSec)}s long.`,
    };
  }
  return { ok: true, lengthSec: endSec - startSec };
}
