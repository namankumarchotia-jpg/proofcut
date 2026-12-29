/**
 * Resource guards for staged uploads / temp files (review-fix round).
 *
 * The upload-session routes in server.ts grew these checks inline
 * (24h session sweep, size cap, disk-space check). This module is the
 * testable home for that logic so the monolith split can swap the
 * inline copies for these without behaviour change:
 *   cleanupOldUploadSessions(dir)  -> sweepExpiredTempEntries(dir, { prefixes: ['staged-'] })
 *   freeDiskBytes(dir)             -> freeDiskBytes(dir)
 *   size + needed/free comparison  -> checkUploadCapacity(...)
 *
 * Safety rules:
 * - The sweep only removes entries whose name matches an explicit
 *   prefix allowlist, only inside the given directory (no recursion
 *   into other trees, no following symlinks: a symlinked entry is
 *   unlinked itself, its target is never touched).
 * - Batch 38 (BATCH37_OWNER_FIXES #5): corrupt sweep/capacity input
 *   fails closed at source. An empty/short/path prefix matches
 *   nothing ('' previously matched EVERY entry), a non-positive or
 *   non-finite maxAgeMs/now deletes nothing, and NaN/Infinity
 *   capacity numbers never read as ok. Unknown free disk space is
 *   unmeasured (null), never Infinity-as-unlimited.
 * - Capacity failures are plain sentences with an HTTP status, never
 *   raw errno/path text.
 */
import fs from 'fs';
import path from 'path';

export const DEFAULT_TEMP_MAX_AGE_MS = 24 * 60 * 60_000;
/** Assembly briefly needs a second copy; keep this much headroom. */
export const DEFAULT_DISK_HEADROOM_BYTES = 256 * 1024 * 1024;

export interface SweepResult {
  removed: string[];
  kept: string[];
  /** Entries matching a prefix that could not be stat'ed/removed. */
  errors: string[];
}

const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]/;
/** A sweep prefix must name a specific temp family: >=3 plain chars. */
function validSweepPrefix(p: unknown): p is string {
  return typeof p === 'string' && p.length >= 3 && p.length <= 64
    && p.trim() === p && !/[/\\\0]/.test(p) && !INVISIBLE.test(p)
    && p !== '.' && p !== '..';
}

export function sweepExpiredTempEntries(
  dir: string,
  opts: {
    prefixes: string[];
    maxAgeMs?: number;
    now?: number;
  }
): SweepResult {
  const result: SweepResult = { removed: [], kept: [], errors: [] };
  // Fail closed BEFORE touching the filesystem: any corrupt guard
  // input means delete nothing and say why in `errors`.
  if (typeof dir !== 'string' || !dir.trim() || dir.includes('\0')) {
    result.errors.push('sweep refused: directory missing/corrupt — nothing deleted');
    return result;
  }
  try { void opts?.prefixes; void opts?.maxAgeMs; void opts?.now; } catch {
    result.errors.push('sweep refused: options unreadable — nothing deleted');
    return result;
  }
  if (!opts || !Array.isArray(opts.prefixes) || opts.prefixes.length === 0
    || opts.prefixes.length > 32 || !opts.prefixes.every(validSweepPrefix)) {
    result.errors.push('sweep refused: prefixes must be specific plain prefixes (>=3 chars, no path) — an empty prefix would match every entry; nothing deleted');
    return result;
  }
  const maxAgeMs = opts.maxAgeMs ?? DEFAULT_TEMP_MAX_AGE_MS;
  if (typeof maxAgeMs !== 'number' || !Number.isFinite(maxAgeMs) || maxAgeMs <= 0) {
    result.errors.push(`sweep refused: maxAgeMs=${String(maxAgeMs)} is not a finite positive age — nothing deleted`);
    return result;
  }
  const now = opts.now ?? Date.now();
  if (typeof now !== 'number' || !Number.isFinite(now) || now <= 0 || now > 4_102_444_800_000) {
    result.errors.push('sweep refused: clock corrupt — nothing deleted on an unmeasured clock');
    return result;
  }
  let entries: string[];
  try {
    entries = fs.readdirSync(dir);
  } catch {
    return result; // no dir yet = nothing to sweep, not an error
  }
  for (const name of entries) {
    if (!opts.prefixes.some((p) => name.startsWith(p))) continue;
    // Defence in depth: readdir names cannot contain '/', but never
    // let a crafted name escape the sweep directory.
    if (name !== path.basename(name) || name === '.' || name === '..') {
      result.errors.push(name);
      continue;
    }
    const full = path.join(dir, name);
    try {
      const st = fs.lstatSync(full); // lstat: symlinks judged by their own age
      if (now - st.mtimeMs > maxAgeMs) {
        // rm on a symlink removes the link, not the target (no follow).
        fs.rmSync(full, { recursive: true, force: true });
        result.removed.push(name);
      } else {
        result.kept.push(name);
      }
    } catch {
      result.errors.push(name);
    }
  }
  return result;
}

/**
 * Free bytes on the filesystem holding `dir`, or null when it cannot
 * be measured. Batch 38: unknown is unmeasured, NOT Infinity —
 * Infinity previously read as unlimited capacity downstream.
 */
export function freeDiskBytes(dir: string): number | null {
  if (typeof dir !== 'string' || !dir.trim() || dir.includes('\0')) return null;
  try {
    const st = fs.statfsSync(dir);
    const free = Number(st.bavail) * Number(st.bsize);
    return Number.isFinite(free) && free >= 0 ? free : null;
  } catch {
    return null;
  }
}

export interface UploadCapacityVerdict {
  ok: boolean;
  status?: 400 | 413 | 507;
  error?: string;
  neededBytes?: number;
}

/**
 * Size + disk guard for one staged upload. `freeBytes` is injectable
 * for tests; pass freeDiskBytes(dir) in production.
 */
export function checkUploadCapacity(params: {
  sizeBytes: number;
  maxBytes: number;
  /** Measured free bytes; null = unmeasured (blocks, never unlimited). */
  freeBytes: number | null;
  headroomBytes?: number;
  formatMb?: (bytes: number) => string;
}): UploadCapacityVerdict {
  // Batch 78 (batch77 hunt #3): caller formatMb output never ships
  // in user errors (guarantee/phone injection) and its getter is
  // never read. Sizes format internally only.
  const fmt = (b: number) => `${Math.round(b / (1024 * 1024))} MB`;
  try {
    if (!params || typeof params !== 'object') {
      return { ok: false, status: 400, error: 'That upload has no size. Pick the file again and retry.' };
    }
    params = { sizeBytes: params.sizeBytes, maxBytes: params.maxBytes,
      freeBytes: params.freeBytes, headroomBytes: params.headroomBytes };
  } catch {
    return { ok: false, status: 400, error: 'The upload space check could not be measured. Retry in a moment.' };
  }
  if (!params || typeof params.sizeBytes !== 'number'
    || !Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0) {
    return { ok: false, status: 400, error: 'That upload has no size. Pick the file again and retry.' };
  }
  // Batch 38: a NaN/Infinity/non-positive cap previously admitted
  // any size (size > NaN is false), incl. a 1TB upload ok:true.
  if (typeof params.maxBytes !== 'number'
    || !Number.isFinite(params.maxBytes) || params.maxBytes <= 0) {
    return { ok: false, status: 400, error: 'The upload limit could not be measured. Retry in a moment.' };
  }
  const headroomBytes = params.headroomBytes ?? DEFAULT_DISK_HEADROOM_BYTES;
  if (typeof headroomBytes !== 'number'
    || !Number.isFinite(headroomBytes) || headroomBytes < 0) {
    return { ok: false, status: 400, error: 'The upload space check could not be measured. Retry in a moment.' };
  }
  if (params.sizeBytes > params.maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `That file is ${fmt(params.sizeBytes)} — over the ${fmt(params.maxBytes)} upload limit. Trim it or export a smaller copy, then upload again.`,
    };
  }
  const neededBytes = params.sizeBytes + headroomBytes;
  if (!Number.isFinite(neededBytes)) {
    return { ok: false, status: 400, error: 'The upload space check could not be measured. Retry in a moment.' };
  }
  // Batch 38: NaN/Infinity/null free space previously passed ok:true.
  if (typeof params.freeBytes !== 'number'
    || !Number.isFinite(params.freeBytes) || params.freeBytes < 0) {
    return {
      ok: false,
      status: 507,
      neededBytes,
      error: 'Server disk space could not be measured, so this upload was not started. Retry in a moment.',
    };
  }
  if (params.freeBytes < neededBytes) {
    return {
      ok: false,
      status: 507,
      neededBytes,
      error: `Not enough server disk space for a ${fmt(params.sizeBytes)} upload (about ${fmt(Math.max(0, params.freeBytes))} free). Free space or upload a smaller/trimmed file.`,
    };
  }
  return { ok: true, neededBytes };
}
