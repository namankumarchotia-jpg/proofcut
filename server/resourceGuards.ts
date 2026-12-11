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

export function sweepExpiredTempEntries(
  dir: string,
  opts: {
    prefixes: string[];
    maxAgeMs?: number;
    now?: number;
  }
): SweepResult {
  const maxAgeMs = opts.maxAgeMs ?? DEFAULT_TEMP_MAX_AGE_MS;
  const now = opts.now ?? Date.now();
  const result: SweepResult = { removed: [], kept: [], errors: [] };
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

/** Free bytes on the filesystem holding `dir`; Infinity if unknown. */
export function freeDiskBytes(dir: string): number {
  try {
    const st = fs.statfsSync(dir);
    return Number(st.bavail) * Number(st.bsize);
  } catch {
    return Number.POSITIVE_INFINITY;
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
  freeBytes: number;
  headroomBytes?: number;
  formatMb?: (bytes: number) => string;
}): UploadCapacityVerdict {
  const fmt = params.formatMb ?? ((b: number) => `${Math.round(b / (1024 * 1024))} MB`);
  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0) {
    return { ok: false, status: 400, error: 'That upload has no size. Pick the file again and retry.' };
  }
  if (params.sizeBytes > params.maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `That file is ${fmt(params.sizeBytes)} — over the ${fmt(params.maxBytes)} upload limit. Trim it or export a smaller copy, then upload again.`,
    };
  }
  const neededBytes = params.sizeBytes + (params.headroomBytes ?? DEFAULT_DISK_HEADROOM_BYTES);
  if (Number.isFinite(params.freeBytes) && params.freeBytes < neededBytes) {
    return {
      ok: false,
      status: 507,
      neededBytes,
      error: `Not enough server disk space for a ${fmt(params.sizeBytes)} upload (about ${fmt(Math.max(0, params.freeBytes))} free). Free space or upload a smaller/trimmed file.`,
    };
  }
  return { ok: true, neededBytes };
}
