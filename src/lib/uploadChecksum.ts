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

export function normalizeSha256Hex(value: string): string | null {
  const v = (value || '').trim().toLowerCase();
  return SHA256_HEX_RE.test(v) ? v : null;
}

/** SHA-256 hex of bytes. Async because WebCrypto is async. */
export async function sha256Hex(data: Uint8Array): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    data as BufferSource
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface ChecksumVerification {
  ok: boolean;
  /** Actual digest computed from the bytes (null if expected was malformed). */
  actual: string | null;
  reason: 'match' | 'mismatch' | 'malformed_expected';
}

/** Verify bytes against an expected hex digest (chunk or whole file). */
export async function verifyChecksum(
  data: Uint8Array,
  expectedHex: string
): Promise<ChecksumVerification> {
  const expected = normalizeSha256Hex(expectedHex);
  if (!expected) return { ok: false, actual: null, reason: 'malformed_expected' };
  const actual = await sha256Hex(data);
  return { ok: actual === expected, actual, reason: actual === expected ? 'match' : 'mismatch' };
}

/** Compare two digests without early exit on the first differing char. */
export function verifyChecksumHex(actualHex: string, expectedHex: string): boolean {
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

export function emptyChecksumManifest(
  sizeBytes: number,
  chunkSize: number,
  wholeFileSha256?: string | null
): ChunkChecksumManifest {
  const totalChunks = Math.max(1, Math.ceil(sizeBytes / chunkSize));
  return {
    chunkSize,
    totalChunks,
    chunkSha256: Array.from({ length: totalChunks }, () => null),
    wholeFileSha256: wholeFileSha256 ? normalizeSha256Hex(wholeFileSha256) : null,
  };
}

/** Indices whose digest is missing or malformed — the re-send list. */
export function chunksNeedingResend(manifest: ChunkChecksumManifest): number[] {
  const out: number[] = [];
  for (let i = 0; i < manifest.totalChunks; i++) {
    if (!isValidSha256Hex(manifest.chunkSha256[i] ?? '')) out.push(i);
  }
  return out;
}

export function manifestComplete(manifest: ChunkChecksumManifest): boolean {
  return chunksNeedingResend(manifest).length === 0;
}
