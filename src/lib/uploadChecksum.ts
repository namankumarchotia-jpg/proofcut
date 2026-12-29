/**
 * Upload integrity: per-chunk + whole-file SHA-256 helpers.
 *
 * Isomorphic (WebCrypto `crypto.subtle`, available in browsers and
 * Node >= 19) so the client that slices the file and any test/tooling
 * compute identical digests. The server side should NOT load a 3 GB
 * file into memory to hash it — stream it (wiring below).
 *
 * Why: chunked upload previously verified only byte counts. A same-size
 * corruption (bit flip, wrong part spliced, truncated-then-padded part)
 * passed assembly and surfaced later as a confusing "damaged file"
 * FFmpeg error, with no way to re-send just the bad part.
 *
 * ── Server wiring for coordinator (server.ts, not edited by Worker 5) ──
 * 1. Client: for each 8 MB part, `x-chunk-sha256: await sha256Hex(part)`;
 *    at init, send `sha256: await sha256Hex(wholeFile)` when the file is
 *    small enough to hash in memory, else omit (per-chunk still applies).
 * 2. PUT chunk handler: after writing the part tmp file, stream-hash it:
 *      import { createHash } from 'crypto';
 *      const h = createHash('sha256');
 *      for await (const c of fs.createReadStream(tmp)) h.update(c);
 *      if (!isValidSha256Hex(header) || h.digest('hex') !== header)
 *        -> 400 { error: 'Upload part N failed its checksum. It will be
 *           retried.', index } and delete tmp (client re-sends that part).
 * 3. Complete handler: after assembly, stream-hash the assembled file
 *    and compare with meta.sha256 via verifyChecksumHex(); on mismatch
 *    keep the parts, return 409 with receivedChunks so the client can
 *    re-send parts instead of restarting a 3 GB upload.
 * 4. Store `sha256` in UploadSessionMeta at init (validate with
 *    isValidSha256Hex; reject malformed digests at init, not at complete).
 */

export const CHUNK_CHECKSUM_HEADER = 'x-chunk-sha256';

const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

export function isValidSha256Hex(value: unknown): value is string {
  return typeof value === 'string' && SHA256_HEX_RE.test(value.trim().toLowerCase());
}

/** Batch41: non-string digests degrade to null, never throw. */
export function normalizeSha256Hex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  return SHA256_HEX_RE.test(v) ? v : null;
}

/** SHA-256 hex of bytes. Async because WebCrypto is async. */
/** Batch 91: one byte-view rule for sha256Hex/verifyChecksum —
 *  any ArrayBuffer view (incl. DataView) or ArrayBuffer reads as
 *  its bytes; previously sha256Hex reinterpreted views that
 *  verifyChecksum rejected as malformed_data. */
function toBytes(data: unknown): Uint8Array | null {
  try {
    if (data instanceof Uint8Array) return data;
    if (ArrayBuffer.isView(data)) {
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
  } catch {
    return null;
  }
  return null;
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  // Batch 65 (batch64 hunt #7): non-bytes / missing WebCrypto
  // degrade to '' — an invalid digest every caller already
  // rejects via isValidSha256Hex — never a throw.
  const bytes = toBytes(data);
  if (!bytes || !globalThis.crypto?.subtle?.digest) return '';
  try {
    const digest = await globalThis.crypto.subtle.digest(
      'SHA-256',
      bytes as BufferSource
    );
    return [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
}

export interface ChecksumVerification {
  ok: boolean;
  /** Actual digest computed from the bytes (null if expected was malformed). */
  actual: string | null;
  reason: 'match' | 'mismatch' | 'malformed_expected' | 'malformed_data';
}

/** Verify bytes against an expected hex digest (chunk or whole file). */
export async function verifyChecksum(
  data: Uint8Array,
  expectedHex: unknown
): Promise<ChecksumVerification> {
  const expected = normalizeSha256Hex(expectedHex);
  if (!expected) return { ok: false, actual: null, reason: 'malformed_expected' };
  if (!toBytes(data)) {
    return { ok: false, actual: null, reason: 'malformed_data' };
  }
  const actual = await sha256Hex(data);
  if (!actual) return { ok: false, actual: null, reason: 'malformed_data' };
  return { ok: actual === expected, actual, reason: actual === expected ? 'match' : 'mismatch' };
}

/** Compare two digests without early exit on the first differing char. */
export function verifyChecksumHex(actualHex: unknown, expectedHex: unknown): boolean {
  const a = normalizeSha256Hex(actualHex);
  const b = normalizeSha256Hex(expectedHex);
  if (!a || !b) return false;
  let diff = 0;
  for (let i = 0; i < 64; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface ChunkChecksumManifest {
  chunkSize: number;
  totalChunks: number;
  /** Per-chunk digests in index order; null = not yet computed/received. */
  chunkSha256: Array<string | null>;
  wholeFileSha256: string | null;
}

/**
 * Sanity ceiling on chunk count (disclosed planning default): the real
 * upload cap is 3 GB in 8 MB parts = 384 chunks, so anything near this
 * is corrupt input, not a plan. Keeps a corrupt size/chunkSize pair from
 * allocating an unbounded digest array.
 */
export const MAX_MANIFEST_CHUNKS = 1_000_000;
/** Batch41: chunk sizes are whole bytes; a fractional chunkSize
 * (0.5) previously read complete. Ceiling matches the strict guard. */
export const MAX_MANIFEST_CHUNK_BYTES = 64 * 1024 * 1024;
/** Batch 65: the disclosed upload cap; size binding uses it. */
export const MAX_MANIFEST_SIZE_BYTES = 3 * 1024 * 1024 * 1024;

const chunkSizeValid = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_MANIFEST_CHUNK_BYTES;

function manifestShapeValid(manifest: ChunkChecksumManifest | null | undefined): boolean {
  try {
    return (
      !!manifest &&
      typeof manifest === 'object' &&
      Number.isInteger(manifest.totalChunks) &&
      manifest.totalChunks >= 1 &&
      manifest.totalChunks <= MAX_MANIFEST_CHUNKS &&
      chunkSizeValid(manifest.chunkSize) &&
      Array.isArray(manifest.chunkSha256) &&
      manifest.chunkSha256.length === manifest.totalChunks
    );
  } catch {
    return false; // throwing getters: corrupt, never echo (batch 91)
  }
}

/** Canonical digest = exact lowercase hex, no padding (batch 91). */
const isCanonicalSha256Hex = (v: unknown): v is string =>
  typeof v === 'string' && SHA256_HEX_RE.test(v);

/**
 * Batch 28 (defect 2): a NaN size previously produced totalChunks NaN
 * with zero digests, which manifestComplete read as complete, and
 * chunkSize 0 threw RangeError. Invalid size/chunkSize now yields an
 * inspectable corrupt manifest (totalChunks 0, no digests) that never
 * reads complete — construction never throws.
 */
export function emptyChecksumManifest(
  sizeBytes: number,
  chunkSize: number,
  wholeFileSha256?: string | null
): ChunkChecksumManifest {
  const whole = normalizeSha256Hex(wholeFileSha256);
  // Batch 91 (batch90 hunt #4): a supplied-but-malformed whole-file
  // digest is corrupt input, not "no whole digest yet" — it was
  // silently nulled and the caller read a bound manifest. The
  // corrupt shape (totalChunks 0) never reads complete/resendable.
  const malformedWhole = wholeFileSha256 !== undefined
    && wholeFileSha256 !== null && whole === null;
  // Batch41: fractional size/chunkSize is corrupt, never a manifest.
  const totalChunks = !malformedWhole
    && Number.isInteger(sizeBytes) && sizeBytes > 0
      && sizeBytes <= MAX_MANIFEST_SIZE_BYTES && chunkSizeValid(chunkSize)
      ? Math.ceil(sizeBytes / chunkSize)
      : 0;
  if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > MAX_MANIFEST_CHUNKS) {
    return {
      chunkSize: chunkSizeValid(chunkSize) ? chunkSize : 0,
      totalChunks: 0, chunkSha256: [], wholeFileSha256: whole,
    };
  }
  return {
    chunkSize,
    totalChunks,
    chunkSha256: Array.from({ length: totalChunks }, () => null),
    wholeFileSha256: whole,
  };
}

/**
 * Indices whose digest is missing or malformed — the re-send list
 * (a short digest array lists its missing tail).
 *
 * Batch 65: a corrupt manifest returns null, distinguishable
 * from [] ("nothing missing") — previously both read [], so a
 * corrupt manifest looked fully received. Callers must treat
 * null as unmeasured and re-plan, never as complete.
 */
export function chunksNeedingResend(manifest: ChunkChecksumManifest): number[] | null {
  try {
    if (
      !manifest ||
      typeof manifest !== 'object' ||
      !Number.isInteger(manifest.totalChunks) ||
      manifest.totalChunks < 1 ||
      manifest.totalChunks > MAX_MANIFEST_CHUNKS ||
      !chunkSizeValid(manifest.chunkSize) ||
      !Array.isArray(manifest.chunkSha256) ||
      manifest.chunkSha256.length > manifest.totalChunks
    ) {
      return null;
    }
    // Batch 91 (batch90 hunt #4): a supplied-but-garbage whole-file
    // digest is corrupt/unmeasured (null), never [] "nothing
    // missing". A null whole digest is legitimately not-yet-known.
    if (manifest.wholeFileSha256 !== null
      && manifest.wholeFileSha256 !== undefined
      && !isValidSha256Hex(manifest.wholeFileSha256)) {
      return null;
    }
    const out: number[] = [];
    for (let i = 0; i < manifest.totalChunks; i++) {
      // Missing, malformed, or non-canonical (padded/uppercase —
      // the server compares lowercase hex) digests need re-send /
      // re-normalisation, never silent acceptance.
      if (!isCanonicalSha256Hex(manifest.chunkSha256[i])) out.push(i);
    }
    return out;
  } catch {
    return null; // throwing getters: unmeasured, never echo
  }
}

/**
 * Complete requires a valid shape, every chunk digest present and
 * well-formed, AND a valid whole-file digest — chunk digests alone
 * never prove the assembled file (batch 28, defect 2).
 *
 * Batch 65: size binding is required (no size = unmeasured,
 * never complete on shape alone; the manifest must describe
 * THIS file within the disclosed 3 GB upload cap), and the
 * manifest's own warnings are incorporated — duplicate chunk
 * digests or a whole-file digest equal to a chunk digest in a
 * multi-chunk file no longer read complete.
 */
export function manifestComplete(
  manifest: ChunkChecksumManifest,
  sizeBytes?: number
): boolean {
  if (!manifestShapeValid(manifest)) return false;
  if (!Number.isInteger(sizeBytes) || (sizeBytes as number) <= 0
      || (sizeBytes as number) > MAX_MANIFEST_SIZE_BYTES
      || Math.ceil((sizeBytes as number) / manifest.chunkSize)
        !== manifest.totalChunks) {
    return false;
  }
  if (!isValidSha256Hex(manifest.wholeFileSha256 ?? '')) return false;
  if (checksumManifestWarnings(manifest).length > 0) return false;
  const resend = chunksNeedingResend(manifest);
  return resend !== null && resend.length === 0;
}

/**
 * Batch41 disclosure: duplicate chunk digests (legit only for
 * genuinely repeated chunks) and a whole-file digest equal to a
 * chunk digest in a multi-chunk file are surfaced, never silently
 * complete. Empty array = nothing to disclose.
 */
export function checksumManifestWarnings(
  manifest: ChunkChecksumManifest | null | undefined
): string[] {
  if (!manifestShapeValid(manifest)) {
    return ['checksum manifest shape is corrupt — completeness unmeasured'];
  }
  const m = manifest as ChunkChecksumManifest;
  try {
    const warnings: string[] = [];
    // Batch 91 (batch90 hunt #4): missing/malformed digests were
    // invisible here — an all-null manifest warned [] and read
    // complete-ish. Every gap is disclosed; empty warnings now
    // means every digest present, canonical and plausible.
    let missing = 0;
    let malformed = 0;
    let nonCanonical = 0;
    const digests: string[] = [];
    for (const d of m.chunkSha256) {
      if (d === null || d === undefined) { missing += 1; continue; }
      const normalized = normalizeSha256Hex(d);
      if (!normalized) { malformed += 1; continue; }
      if (!isCanonicalSha256Hex(d)) nonCanonical += 1;
      digests.push(normalized);
    }
    if (missing > 0) {
      warnings.push(
        `${missing} chunk digest(s) missing — upload completeness unmeasured until every part is hashed`
      );
    }
    if (malformed > 0) {
      warnings.push(
        `${malformed} chunk digest(s) malformed — not SHA-256 hex, parts must be re-hashed/re-sent`
      );
    }
    if (nonCanonical > 0) {
      warnings.push(
        `${nonCanonical} chunk digest(s) non-canonical (padded/uppercase) — normalise to lowercase hex before comparison`
      );
    }
    if (new Set(digests).size !== digests.length) {
      warnings.push(
        'duplicate chunk digests — legitimate only for genuinely repeated chunks; verify parts are not spliced copies'
      );
    }
    const whole = normalizeSha256Hex(m.wholeFileSha256);
    if (m.wholeFileSha256 === null || m.wholeFileSha256 === undefined) {
      warnings.push(
        'whole-file digest missing — assembled file cannot be verified'
      );
    } else if (!whole) {
      warnings.push(
        'whole-file digest malformed — not SHA-256 hex, completeness unmeasured'
      );
    } else {
      if (!isCanonicalSha256Hex(m.wholeFileSha256)) {
        warnings.push(
          'whole-file digest non-canonical (padded/uppercase) — normalise to lowercase hex before comparison'
        );
      }
      // Whole == ANY chunk in a multi-chunk file, even when it is
      // the only digest present so far (previously required >1
      // present digests and warned []).
      if (m.totalChunks > 1 && digests.includes(whole)) {
        warnings.push(
          'whole-file digest equals a chunk digest in a multi-chunk file — implausible, verify assembly'
        );
      }
    }
    return warnings;
  } catch {
    return ['checksum manifest unreadable — completeness unmeasured'];
  }
}
