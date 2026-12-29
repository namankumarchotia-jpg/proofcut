/**
 * Batch 29 piece D — persisted upload checksum digests.
 *
 * Batch 28 wired the checksum-manifest audit into upload completion,
 * but sessions persisted no digests (the per-chunk x-chunk-sha256
 * header was verified in flight and discarded), so digestVerified
 * could never honestly be true. This module is the record half:
 * chunk digests verified at PUT time and the whole-file digest are
 * persisted in the session meta (and a sidecar record beside the
 * assembled staged file), sanitised on every load, and re-verified
 * against the part bytes during assembly. digestVerified may read
 * true only when every chunk digest was client-supplied, verified
 * against the received bytes, re-verified at assembly, and the
 * whole-file digest matches the assembled bytes.
 *
 * Honesty rules:
 *  - Old sessions/records without digests read unmeasured (warn),
 *    never verified, and are never backfilled with server-computed
 *    hashes dressed up as client verification. A server-computed
 *    whole-file digest is recorded as exactly that (provenance
 *    field), useful for later tamper checks, not as proof the
 *    client sent those bytes.
 *  - Malformed persisted digests degrade to null (unmeasured) on
 *    sanitize; well-formed but wrong digests fail re-verification
 *    at assembly and block.
 *  - Batch41 (batch40 hunt, worst): digestVerified requires a
 *    non-empty chunk array whose length equals a capped
 *    totalChunks, size/chunk/total consistency, and a
 *    client-supplied expected whole-file digest matching assembly.
 *    Previously totalChunks=2,000,000 sanitized to chunkSha256=[]
 *    and every() vacuously minted digestVerified:true with a
 *    disclosure claiming all 0 chunks were client-supplied; an
 *    absent expected digest still "matched" the server hash of
 *    itself; chunksReverified:"false" verified; a non-string
 *    filename threw; future recordedAt / traversal filename were
 *    kept. Stored disclosure text is never trusted — it is always
 *    recomputed from the evidence.
 *  - Pure/local, zero provider calls. Nothing publishes; assembled
 *    media still ends at the human approval gate.
 *  - Batch 94 (batch93 hunt #2): a persisted record can no longer
 *    self-certify. sanitizeUploadDigestRecord ignores the stored
 *    digestVerified claim for minting: verified requires
 *    out-of-band byte evidence (caller re-verified the assembled
 *    bytes and supplies that digest), a sane recordedAt clock
 *    (2020..now+5min, ISO shape — 1970 no longer verifies),
 *    distinct chunk digests, and (multi-chunk) a whole-file
 *    digest distinct from every chunk. Guarantee/clearance and
 *    ADS (colon) filenames are withheld, and an over-long
 *    uploadId is refused whole instead of truncating at 120
 *    into an identity collision. digestDisclosure prints the
 *    verified sentence only with shape/clock/identity/byte-
 *    evidence legs, never from digest strings alone.
 */
import { isValidSha256Hex, normalizeSha256Hex } from './uploadChecksum';
import { ownerClaimLabelUnsafe } from './ownerTextFold';

export const UPLOAD_DIGEST_RECORD_VERSION = 'upload-digests-v1-2026-12-14-batch29';

export interface UploadDigestRecord {
  version: typeof UPLOAD_DIGEST_RECORD_VERSION;
  uploadId: string;
  filename: string;
  sizeBytes: number;
  totalChunks: number;
  chunkSize: number;
  /** Per-chunk client-supplied digests, verified at PUT; null = none supplied. */
  chunkSha256: Array<string | null>;
  /** Client-supplied whole-file digest from init; null = not supplied. */
  expectedWholeFileSha256: string | null;
  /** Whole-file digest computed server-side over the assembled bytes. */
  assembledWholeFileSha256: string | null;
  /** True only after assembly re-verified every chunk + whole file. */
  digestVerified: boolean;
  recordedAt: string;
  disclosure: string;
}

const INVISIBLE = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
// Batch 72 (batch71 hunt #5): allocation cap well below the old
// 1,000,000 — sanitizeChunkDigests must never allocate a million
// entries for a corrupt/forged total. 10k chunks at any sane chunk
// size is already far beyond a reel upload.
export const UPLOAD_DIGEST_MAX_TOTAL_CHUNKS = 10_000;
const MAX_TOTAL_CHUNKS = UPLOAD_DIGEST_MAX_TOTAL_CHUNKS;
const MAX_CHUNK_BYTES = 64 * 1024 * 1024;
const CLOCK_SKEW_MS = 5 * 60_000;

const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
/** Phone-like: a digit run (any script, separators allowed) with
 * 9+ digits. A date-stamped name (2026-12-14, 8 digits) passes. */
export function uploadIdentityPhoneLike(text: string): boolean {
  return (foldDigits(text).match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}

/** Batch 94: guarantee/clearance claim screen for persisted
 * identity text (separator/leet/homoglyph fold, spelled phone,
 * credential assignment). Bare "cleared" is not a claim;
 * leet-obfuscated cl34red is. Licence labels are not identity
 * text and are never screened here. */
const squashClaims = (t: string): string => foldDigits(t).toLowerCase()
  .replace(/[\u0430\u03b1]/g, 'a').replace(/[\u0435\u03b5]/g, 'e')
  .replace(/[\u043e\u03bf]/g, 'o').replace(/\u0440/g, 'p')
  .replace(/\u0441/g, 'c').replace(/\u0445/g, 'x')
  .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
  .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/@/g, 'a').replace(/\$/g, 's')
  .replace(/[^a-z]/g, '');
const CLAIM_SQUASHED =
  /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse/;
const SPELLED_PHONE =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._/;:-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
function identityClaimLike(text: string): boolean {
  // Batch 120 (batch119 hunt #1): belt the owner fold — secret/
  // token label+code incl. squashed/leet forms (secret_hunter2,
  // s3cret, tokenabc123) and disregard/forget/override injection
  // withhold whole, so a screened filename is never recorded
  // verbatim with digestVerified stamped true. Bare secret/token
  // noun prose and clean CC-BY 4.0 stay verbatim, never cleared.
  return ownerClaimLabelUnsafe(text)
    || /\bcl[34][34]red\b/i.test(text)
    || CLAIM_SQUASHED.test(squashClaims(text))
    || SPELLED_PHONE.test(text)
    || /\b(secret|token|password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*\S+/i.test(text)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(text);
}

/** A bare filename: no path separators, traversal, or invisibles.
 * Batch 72: a phone-like filename is withheld whole (''), never
 * persisted or echoed. Batch 94: ADS colon, trailing dot and
 * guarantee/clearance claim names are withheld whole too. */
function cleanFilename(v: unknown): string {
  if (typeof v !== 'string' || INVISIBLE.test(v)) return '';
  const name = v.replace(/\s+/g, ' ').trim();
  if (!name || name.length > 160 || name.includes('/') || name.includes('\\')
    || name.includes(':') || name.endsWith('.')
    || name === '.' || name === '..' || uploadIdentityPhoneLike(name)
    || identityClaimLike(name)) return '';
  return name;
}

export const UPLOAD_DIGEST_MAX_UPLOAD_ID_CHARS = 120;
/** Batch 72: phone-like upload ids are withheld whole.
 * Batch 94: an over-long id is refused whole, never truncated
 * into another upload's identity; separators/ADS/claims too. */
function cleanUploadId(v: unknown): string {
  if (typeof v !== 'string' || INVISIBLE.test(v)) return '';
  const id = v.replace(/\s+/g, ' ').trim();
  if (!id || id.length > UPLOAD_DIGEST_MAX_UPLOAD_ID_CHARS
    || /[\s/\\:]/.test(id) || id === '.' || id === '..'
    || uploadIdentityPhoneLike(id) || identityClaimLike(id)) return '';
  return id;
}

function shapeConsistent(sizeBytes: unknown, totalChunks: unknown, chunkSize: unknown): boolean {
  return Number.isInteger(sizeBytes) && (sizeBytes as number) > 0
    && Number.isInteger(totalChunks) && (totalChunks as number) >= 1
    && (totalChunks as number) <= MAX_TOTAL_CHUNKS
    && Number.isInteger(chunkSize) && (chunkSize as number) >= 1
    && (chunkSize as number) <= MAX_CHUNK_BYTES
    && Math.ceil((sizeBytes as number) / (chunkSize as number)) === totalChunks;
}

const CLOCK_MIN_MS = Date.UTC(2020, 0, 1);
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/;
/** Batch 94: sane clock window + ISO shape. A 1970 (or prose /
 * rollover) recordedAt is untrustworthy and can never verify;
 * it normalises to the epoch unmeasured marker. */
function recordedAtTrustworthy(v: unknown, nowMs: number): v is string {
  if (typeof v !== 'string' || !ISO_TIMESTAMP.test(v)) return false;
  const ms = Date.parse(v);
  return Number.isFinite(ms) && ms >= CLOCK_MIN_MS
    && ms <= nowMs + CLOCK_SKEW_MS;
}

/**
 * The one digestVerified recomputation, shared by build + sanitize.
 * Every leg is required; an empty chunk array can never verify.
 */
function evidenceVerifies(input: {
  claimed: unknown;
  chunkSha256: readonly (string | null)[];
  totalChunks: unknown;
  sizeBytes: unknown;
  chunkSize: unknown;
  expectedWholeFileSha256: string | null;
  assembledWholeFileSha256: string | null;
  identityOk: boolean;
  recordedAt: unknown;
  nowMs: number;
}): boolean {
  return input.claimed === true
    && input.identityOk
    && shapeConsistent(input.sizeBytes, input.totalChunks, input.chunkSize)
    && Array.isArray(input.chunkSha256)
    && input.chunkSha256.length === input.totalChunks
    && input.chunkSha256.length > 0
    && input.chunkSha256.every((d) => d !== null && isValidSha256Hex(d))
    // Batch 94: duplicate chunk digests are forged-shaped (or
    // identical-chunk media) — either way not byte proof, so
    // they read unmeasured, never verified. A multi-chunk
    // whole-file digest equal to a chunk digest is likewise
    // impossible for real assembled bytes.
    && new Set(input.chunkSha256).size === input.chunkSha256.length
    && (input.chunkSha256.length === 1
      || !(input.chunkSha256 as readonly (string | null)[])
        .includes(input.assembledWholeFileSha256))
    && input.expectedWholeFileSha256 !== null
    && input.assembledWholeFileSha256 !== null
    && input.expectedWholeFileSha256 === input.assembledWholeFileSha256
    && recordedAtTrustworthy(input.recordedAt, input.nowMs);
}

/**
 * Sanitise a persisted digest array read from session meta / sidecar.
 * Length is forced to totalChunks; malformed entries degrade to null
 * (unmeasured), never trusted and never dropped silently into a
 * shorter array that could read complete. An over-ceiling total
 * yields [] — callers must treat that as corrupt/unmeasured, and
 * evidenceVerifies can never mint verified from it.
 */
export function sanitizeChunkDigests(raw: unknown, totalChunks: number): Array<string | null> {
  const total = Number.isInteger(totalChunks) && totalChunks > 0 && totalChunks <= MAX_TOTAL_CHUNKS
    ? totalChunks
    : 0;
  const arr = Array.isArray(raw) ? raw : [];
  return Array.from({ length: total }, (_, i) => {
    try { return normalizeSha256Hex(arr[i]); } catch { return null; }
  });
}

export function sanitizeWholeFileDigest(raw: unknown): string | null {
  return normalizeSha256Hex(raw);
}

/** Out-of-band byte evidence for a persisted record: the caller
 * re-read the assembled bytes, re-verified every chunk against
 * its digest, and supplies the whole-file digest it computed
 * from those bytes. This — never the stored claim — is what
 * can mint digestVerified on load (batch 94). */
export interface UploadDigestByteEvidence {
  chunksReverifiedAgainstBytes: unknown;
  assembledWholeFileSha256: unknown;
}

/** Sanitise a persisted sidecar record; unverifiable shape =
 * undefined. Batch 94: without out-of-band byte evidence the
 * record sanitizes to unmeasured/partial (digestVerified
 * false) however complete its stored claim looks — a forged
 * sidecar cannot self-certify. */
export function sanitizeUploadDigestRecord(
  raw: unknown,
  nowMs: number = Date.now(),
  byteEvidence?: UploadDigestByteEvidence
): UploadDigestRecord | undefined {
  try {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  if (r.version !== UPLOAD_DIGEST_RECORD_VERSION) return undefined;
  const uploadId = cleanUploadId(r.uploadId);
  const filename = cleanFilename(r.filename);
  // No Number() coercion: "2" chunks / true size are corrupt records.
  const { totalChunks, sizeBytes, chunkSize } = r;
  if (!uploadId || !filename
    || !shapeConsistent(sizeBytes, totalChunks, chunkSize)) return undefined;
  const chunkSha256 = sanitizeChunkDigests(r.chunkSha256, totalChunks as number);
  const expectedWholeFileSha256 = sanitizeWholeFileDigest(r.expectedWholeFileSha256);
  const assembledWholeFileSha256 = sanitizeWholeFileDigest(r.assembledWholeFileSha256);
  const clock = Number.isFinite(nowMs) ? nowMs : Date.now();
  const recordedAt = recordedAtTrustworthy(r.recordedAt, clock)
    ? r.recordedAt
    : new Date(0).toISOString();
  // Getter-safe evidence read: unreadable evidence = no evidence.
  let evidenceDigest: string | null = null;
  let evidenceChecked = false;
  try {
    evidenceChecked = byteEvidence?.chunksReverifiedAgainstBytes === true;
    evidenceDigest = normalizeSha256Hex(
      byteEvidence?.assembledWholeFileSha256);
  } catch { evidenceChecked = false; evidenceDigest = null; }
  const byteEvidenceOk = evidenceChecked && evidenceDigest !== null
    && evidenceDigest === expectedWholeFileSha256
    && evidenceDigest === assembledWholeFileSha256;
  const digestVerified = evidenceVerifies({
    // The stored digestVerified claim is ignored for minting.
    claimed: byteEvidenceOk,
    chunkSha256,
    totalChunks,
    sizeBytes,
    chunkSize,
    expectedWholeFileSha256,
    assembledWholeFileSha256,
    identityOk: true,
    recordedAt: r.recordedAt,
    nowMs: clock,
  });
  return {
    version: UPLOAD_DIGEST_RECORD_VERSION,
    uploadId,
    filename,
    sizeBytes: sizeBytes as number,
    totalChunks: totalChunks as number,
    chunkSize: chunkSize as number,
    chunkSha256,
    expectedWholeFileSha256,
    assembledWholeFileSha256,
    digestVerified,
    recordedAt,
    // Never trust stored disclosure text; recompute from evidence.
    disclosure: digestDisclosure({
      chunkSha256, expectedWholeFileSha256, assembledWholeFileSha256,
      digestVerified, uploadId, filename,
      sizeBytes: sizeBytes as number, totalChunks: totalChunks as number,
      chunkSize: chunkSize as number, recordedAt,
      byteEvidenceChecked: byteEvidenceOk, nowMs: clock,
    }),
  };
  } catch { return undefined; }
}

export function digestDisclosure(input: {
  chunkSha256: readonly (string | null)[];
  expectedWholeFileSha256: string | null;
  assembledWholeFileSha256: string | null;
  digestVerified: boolean;
  /** Batch 94 legs: without shape/clock/identity/byte-evidence
   * the verified sentence is never printed from strings alone. */
  uploadId?: unknown;
  filename?: unknown;
  sizeBytes?: unknown;
  totalChunks?: unknown;
  chunkSize?: unknown;
  recordedAt?: unknown;
  byteEvidenceChecked?: unknown;
  nowMs?: unknown;
}): string {
  let chunks: readonly (string | null)[] = [];
  let supplied = 0;
  let expected: string | null = null;
  let assembled: string | null = null;
  let reallyVerified = false;
  try {
    chunks = Array.isArray(input?.chunkSha256) ? input.chunkSha256 : [];
    supplied = chunks.filter((d) => isValidSha256Hex(d)).length;
    expected = normalizeSha256Hex(input?.expectedWholeFileSha256);
    assembled = normalizeSha256Hex(input?.assembledWholeFileSha256);
    const clock = Number.isFinite(input?.nowMs)
      ? input.nowMs as number : Date.now();
    // A verified claim without every leg of evidence discloses
    // as unmeasured/partial — never laundered into verified.
    reallyVerified = input?.digestVerified === true
      && input?.byteEvidenceChecked === true
      && cleanUploadId(input?.uploadId) !== ''
      && cleanFilename(input?.filename) !== ''
      && shapeConsistent(input?.sizeBytes, input?.totalChunks, input?.chunkSize)
      && chunks.length === input?.totalChunks
      && chunks.length > 0
      && supplied === chunks.length
      && new Set(chunks).size === chunks.length
      && (chunks.length === 1 || !chunks.includes(assembled))
      && expected !== null
      && assembled !== null
      && expected === assembled
      && recordedAtTrustworthy(input?.recordedAt, clock);
  } catch { reallyVerified = false; }
  if (reallyVerified) {
    return `Upload digest-verified: all ${chunks.length} chunk digest(s) client-supplied, verified on receipt and re-verified at assembly; whole-file SHA-256 matches the client-supplied digest and the assembled bytes.`;
  }
  if (supplied === 0 && !expected) {
    return 'Upload digests unmeasured: no client chunk/whole-file digests were persisted for this session (old session or client did not send them) — assembly is size/presence-checked only, not digest-verified.';
  }
  return `Upload digests partially measured: ${supplied}/${chunks.length} chunk digest(s) persisted` +
    `${expected ? ', whole-file digest supplied at init' : ', no whole-file digest supplied'}` +
    ' — not digest-verified until every chunk and the client-supplied whole file verify.';
}

/** Build the sidecar record sealed at assembly time. Never throws. */
export function buildUploadDigestRecord(input: {
  uploadId: string;
  filename: string;
  sizeBytes: number;
  totalChunks: number;
  chunkSize: number;
  chunkSha256: readonly (string | null)[];
  expectedWholeFileSha256?: string | null;
  assembledWholeFileSha256?: string | null;
  /** Assembly re-verified each part byte-for-byte against its digest. */
  chunksReverified: boolean;
  recordedAt?: string;
}): UploadDigestRecord {
  try {
  const raw = (input ?? {}) as Record<string, unknown>;
  const uploadId = cleanUploadId(raw.uploadId);
  const filename = cleanFilename(raw.filename);
  const chunkSha256 = sanitizeChunkDigests(raw.chunkSha256, raw.totalChunks as number);
  const expectedWholeFileSha256 = sanitizeWholeFileDigest(raw.expectedWholeFileSha256);
  const assembledWholeFileSha256 = sanitizeWholeFileDigest(raw.assembledWholeFileSha256);
  const nowMs = Date.now();
  // Batch 72: corrupt/future recordedAt is normalised to the epoch
  // unmeasured marker — never kept verbatim — while verification
  // still judges the ORIGINAL value, so garbage can never verify.
  const recordedAt = raw.recordedAt === undefined || raw.recordedAt === null
    || raw.recordedAt === ''
    ? new Date(nowMs).toISOString()
    : recordedAtTrustworthy(raw.recordedAt, nowMs)
      ? raw.recordedAt
      : new Date(0).toISOString();
  const digestVerified = evidenceVerifies({
    // Exact boolean only: "false" the string never verifies.
    claimed: raw.chunksReverified,
    chunkSha256,
    totalChunks: raw.totalChunks,
    sizeBytes: raw.sizeBytes,
    chunkSize: raw.chunkSize,
    expectedWholeFileSha256,
    assembledWholeFileSha256,
    identityOk: Boolean(uploadId && filename),
    recordedAt: raw.recordedAt === undefined || raw.recordedAt === null
      || raw.recordedAt === '' ? recordedAt : raw.recordedAt,
    nowMs,
  });
  // Batch 72: corrupt shape normalises to 0s — NaN/string/garbage
  // shape fields are never kept verbatim in the built record.
  const shapeOk = shapeConsistent(raw.sizeBytes, raw.totalChunks, raw.chunkSize);
  return {
    version: UPLOAD_DIGEST_RECORD_VERSION,
    uploadId,
    filename,
    sizeBytes: shapeOk ? raw.sizeBytes as number : 0,
    totalChunks: shapeOk ? raw.totalChunks as number : 0,
    chunkSize: shapeOk ? raw.chunkSize as number : 0,
    chunkSha256,
    expectedWholeFileSha256,
    assembledWholeFileSha256,
    digestVerified,
    recordedAt,
    disclosure: digestDisclosure({
      chunkSha256, expectedWholeFileSha256, assembledWholeFileSha256,
      digestVerified, uploadId, filename,
      sizeBytes: raw.sizeBytes, totalChunks: raw.totalChunks,
      chunkSize: raw.chunkSize, recordedAt,
      byteEvidenceChecked: raw.chunksReverified === true, nowMs,
    }),
  };
  } catch {
    return {
      version: UPLOAD_DIGEST_RECORD_VERSION, uploadId: '', filename: '',
      sizeBytes: 0, totalChunks: 0, chunkSize: 0, chunkSha256: [],
      expectedWholeFileSha256: null, assembledWholeFileSha256: null,
      digestVerified: false, recordedAt: new Date(0).toISOString(),
      disclosure: digestDisclosure({
        chunkSha256: [], expectedWholeFileSha256: null,
        assembledWholeFileSha256: null, digestVerified: false,
      }),
    };
  }
}
