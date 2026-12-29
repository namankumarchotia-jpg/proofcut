/**
 * Batch 29 piece D — content sniffing for upload intake.
 *
 * Batch 28 made extension and MIME agree, but both are caller-supplied
 * labels: a renamed executable/PDF/HTML file with a media extension
 * and a spoofed MIME still passed intake and only failed later inside
 * FFmpeg (or worse, was staged under a media name). This module reads
 * the actual leading bytes (magic numbers) and classifies the file
 * family from content, never from the name.
 *
 * Honesty rules (batches 25-28):
 *  - A recognised signature that disagrees with the claimed
 *    extension/MIME family BLOCKS intake (renamed/corrupt file).
 *  - An unrecognised signature is UNMEASURED, never a pass: the gate
 *    warns in personal mode and blocks in agency mode, disclosed
 *    either way. Some accepted containers (MKV/AVI/HEIC/GIF/WebP...)
 *    are recognised here too so honest uploads are not punished;
 *    anything still unknown needs the ffprobe verification step
 *    (docs/batch29-wiring-sniff-ffprobe.md) before it can be called
 *    verified media.
 *  - Sniffing proves the container signature only. It does not prove
 *    the file decodes, is safe, or is licensed — ffprobe/FFmpeg stay
 *    the arbiters, licence status is surfaced never cleared, and
 *    every path ends at the human approval gate (auto-publish OFF).
 *  - Pure/local, zero provider calls, zero quota. Callers pass a head
 *    slice (64 KB is plenty); the whole file is never loaded to sniff.
 *  - Batch 51 source fix (batch50 hunt 6): FAMILY_EXTENSIONS is
 *    frozen (a pushed extension cannot let a renamed file pass),
 *    container signatures are structurally validated (box/RIFF/
 *    chunk sizes and minimum heads — a forged 12-byte ftyp header
 *    with box size 0 reads unknown, not MP4), gate messages never
 *    echo the filename, and gate(null) blocks instead of throwing.
 *  - Batch 96 owner fix 3 (batch95 hunt #3): gate is getter-safe
 *    (throwing filename/headBytes/mode getters block intake,
 *    never throw echoing); empty-basename and dangerous
 *    double-extension names block; a bare 16-byte ftyp head is
 *    unmeasured in agency (head must cover the ftyp box plus the
 *    next box header; personal warns, ffprobe owed); recognised
 *    media heads are screened for a second container signature
 *    (GIF/ZIP polyglot no longer allows as plain gif).
 *  - Batch 71 source fix (batch70 hunt #5): sniffContent caps the
 *    inspected head at SNIFF_HEAD_BYTES at entry (a view, no copy)
 *    and reports the capped bytesInspected plus headCapped — a
 *    5,000,000-byte input no longer reads bytesInspected=5000000,
 *    and signature/EBML parsing never walks past the head cap.
 */

export const CONTENT_SNIFF_VERSION = 'content-sniff-v1-2026-12-14-batch29';
/** Head bytes a caller should read for sniffing (signatures live early). */
export const SNIFF_HEAD_BYTES = 64 * 1024;

export type SniffedFamily =
  | 'mp4' | 'mov' | 'webm' | 'mkv' | 'avi' | 'mpeg' | 'mp3' | 'wav'
  | 'png' | 'jpg' | 'webp' | 'gif' | 'heic' | 'pdf' | 'zip' | 'executable'
  | 'unknown';

export type SniffedKind = 'video' | 'image' | 'audio' | 'document' | 'archive' | 'executable' | 'unknown';

export interface ContentSniff {
  family: SniffedFamily;
  kind: SniffedKind;
  /** Container brand/detail when the signature carries one (ftyp brand). */
  detail: string | null;
  /** Bytes actually inspected — capped at SNIFF_HEAD_BYTES. */
  bytesInspected: number;
  /** True when the supplied input was larger than the head cap. */
  headCapped: boolean;
  disclosure: string;
}

const KIND_OF: Record<SniffedFamily, SniffedKind> = {
  mp4: 'video', mov: 'video', webm: 'video', mkv: 'video', avi: 'video',
  mpeg: 'video', mp3: 'audio', wav: 'audio', png: 'image', jpg: 'image',
  webp: 'image', gif: 'image', heic: 'image', pdf: 'document',
  zip: 'archive', executable: 'executable', unknown: 'unknown',
};

function ascii(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  for (let i = start; i < start + len && i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function hasBytes(bytes: Uint8Array, offset: number, expected: readonly number[]): boolean {
  if (bytes.length < offset + expected.length) return false;
  return expected.every((b, i) => bytes[offset + i] === b);
}

const u32be = (b: Uint8Array, o: number): number =>
  b[o] * 2 ** 24 + b[o + 1] * 2 ** 16 + b[o + 2] * 256 + b[o + 3];
const u32le = (b: Uint8Array, o: number): number =>
  b[o] + b[o + 1] * 256 + b[o + 2] * 2 ** 16 + b[o + 3] * 2 ** 24;
const u16le = (b: Uint8Array, o: number): number => b[o] + b[o + 1] * 256;
const printableAscii = (text: string): boolean =>
  [...text].every((c) => c.charCodeAt(0) >= 0x20 && c.charCodeAt(0) <= 0x7e);

/** ISO-BMFF brands that mean QuickTime / HEIC-family / generic MP4. */
const MOV_BRANDS = new Set(['qt  ', 'qt']);
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'mif2', 'msf1', 'avif', 'avis']);
const MP4_BRANDS = new Set([
  'isom', 'iso2', 'iso3', 'iso4', 'iso5', 'iso6', 'avc1', 'mp41', 'mp42',
  'mp4v', 'dash', 'iso8', 'iso9', 'M4V ', 'M4VH', 'M4VP', '3gp4', '3gp5',
  '3gp6', '3g2a', '3g2b', '3g2c', 'F4V ', 'F4P ', 'MSNV', 'NDAS', 'NDSC',
]);

/**
 * Parse the EBML header's DocType element (ID 0x4282) from the head
 * slice. EBML vint: leading-bit position gives the byte length; IDs
 * keep their marker bits, sizes strip them (all-ones size = unknown,
 * capped to the slice). Any structural corruption returns null —
 * the family is then unmeasured, never substring-guessed.
 */
function parseEbmlDocType(bytes: Uint8Array): string | null {
  const readVint = (offset: number, keepMarker: boolean): { value: number; length: number } | null => {
    if (offset >= bytes.length) return null;
    const first = bytes[offset];
    if (first === 0) return null;
    let length = 1;
    let mask = 0x80;
    while (length <= 8 && (first & mask) === 0) { length++; mask >>= 1; }
    if (length > 8 || offset + length > bytes.length) return null;
    let value = keepMarker ? first : first & (mask - 1);
    for (let i = 1; i < length; i++) value = value * 256 + bytes[offset + i];
    return { value, length };
  };
  // Header element ID (1A45DFA3, already matched) + size vint.
  const headerSize = readVint(4, false);
  if (!headerSize) return null;
  const headerStart = 4 + headerSize.length;
  const unknownSize = headerSize.value === 2 ** (7 * headerSize.length) - 1;
  const headerEnd = unknownSize
    ? bytes.length
    : Math.min(bytes.length, headerStart + headerSize.value);
  let offset = headerStart;
  while (offset < headerEnd) {
    const id = readVint(offset, true);
    if (!id) return null;
    offset += id.length;
    const size = readVint(offset, false);
    if (!size) return null;
    offset += size.length;
    const dataEnd = offset + size.value;
    if (dataEnd > headerEnd) return null;
    if (id.value === 0x4282) {
      // DocType is a short ASCII string ('webm' / 'matroska').
      if (size.value === 0 || size.value > 32) return null;
      return ascii(bytes, offset, size.value);
    }
    offset = dataEnd;
  }
  return null;
}

/**
 * Classify leading bytes by magic number. Truncated heads that cannot
 * carry a full signature read 'unknown' (unmeasured), never a guess.
 */
export function sniffContent(input: Uint8Array): ContentSniff {
  try {
    return sniffContentInner(input);
  } catch {
    // Batch 96: a hostile Uint8Array subclass/proxy whose length
    // or subarray accessor throws reads unmeasured, never throws
    // echoing the accessor's error text.
    return {
      family: 'unknown', kind: 'unknown', detail: null,
      bytesInspected: 0, headCapped: false,
      disclosure: 'Content sniff unmeasured: head bytes are corrupt/unreadable — not verified media; ffprobe verification is still owed.',
    };
  }
}

function sniffContentInner(input: Uint8Array): ContentSniff {
  // Batch 71: cap at entry — only the head slice is ever inspected
  // or reported, however large the caller's buffer is.
  const headCapped = input instanceof Uint8Array && input.length > SNIFF_HEAD_BYTES;
  const bytes: Uint8Array = input instanceof Uint8Array
    ? input.subarray(0, SNIFF_HEAD_BYTES)
    : new Uint8Array(0);
  const capNote = headCapped
    ? ` Head capped at ${SNIFF_HEAD_BYTES} bytes; bytes past the cap were not inspected.`
    : '';
  const done = (family: SniffedFamily, detail: string | null = null): ContentSniff => ({
    family,
    kind: KIND_OF[family],
    detail,
    bytesInspected: bytes.length,
    headCapped,
    disclosure:
      (family === 'unknown'
        ? 'Content sniff unmeasured: no recognised container signature in the leading bytes — not verified media; ffprobe verification is still owed.'
        : `Content sniff: leading bytes match the ${family.toUpperCase()} signature${detail ? ` (${detail})` : ''}. Signature only — decode safety and licence are not proven by sniffing.`)
      + capNote,
  });
  if (bytes.length < 4) return done('unknown');

  // Executables first: a renamed binary must never read as media.
  if (hasBytes(bytes, 0, [0x4d, 0x5a])) return done('executable', 'MZ/PE header');
  if (hasBytes(bytes, 0, [0x7f, 0x45, 0x4c, 0x46])) return done('executable', 'ELF header');
  if (
    hasBytes(bytes, 0, [0xfe, 0xed, 0xfa, 0xce]) || hasBytes(bytes, 0, [0xfe, 0xed, 0xfa, 0xcf])
    || hasBytes(bytes, 0, [0xce, 0xfa, 0xed, 0xfe]) || hasBytes(bytes, 0, [0xcf, 0xfa, 0xed, 0xfe])
    || hasBytes(bytes, 0, [0xca, 0xfe, 0xba, 0xbe])
  ) return done('executable', 'Mach-O header');
  if (ascii(bytes, 0, 2) === '#!') return done('executable', 'script shebang');

  // Structural validation (batch 51): a bare magic prefix is not
  // enough for a family that can PASS intake. Box/RIFF/chunk sizes
  // and minimum head lengths must be plausible; a forged or
  // truncated signature reads unknown (unmeasured), never media.
  if (ascii(bytes, 0, 5) === '%PDF-') {
    // Header carries a version: %PDF-<digit>.<digit>.
    return bytes.length >= 8 && /^\d\.\d$/.test(ascii(bytes, 5, 3))
      ? done('pdf') : done('unknown');
  }
  if (hasBytes(bytes, 0, [0x50, 0x4b, 0x03, 0x04])) {
    // ZIP local file header is 30 bytes before the filename.
    return bytes.length >= 30
      ? done('zip', 'ZIP local header (docx/xlsx/jar/apk share this)')
      : done('unknown');
  }
  if (hasBytes(bytes, 0, [0x50, 0x4b, 0x05, 0x06])) {
    // Empty-archive end-of-central-directory record is 22 bytes.
    return bytes.length >= 22
      ? done('zip', 'ZIP empty archive record') : done('unknown');
  }

  // Images.
  if (hasBytes(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    // Signature + IHDR chunk (length 13, type, 13 data, CRC) = 33
    // bytes, with non-zero dimensions in the IHDR data.
    const ihdrOk = bytes.length >= 33 && u32be(bytes, 8) === 13
      && ascii(bytes, 12, 4) === 'IHDR'
      && u32be(bytes, 16) > 0 && u32be(bytes, 20) > 0;
    return ihdrOk ? done('png') : done('unknown');
  }
  if (hasBytes(bytes, 0, [0xff, 0xd8, 0xff])) {
    // SOI + a real marker segment: marker byte is not padding/SOI/
    // EOI, and the segment length field is at least its own 2 bytes.
    const marker = bytes[3];
    const segLen = bytes.length >= 6 ? bytes[4] * 256 + bytes[5] : 0;
    const jpgOk = bytes.length >= 16 && marker !== 0x00 && marker !== 0xd8
      && marker !== 0xd9 && marker !== 0xff && segLen >= 2;
    return jpgOk ? done('jpg') : done('unknown');
  }
  if (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a') {
    // Header + logical screen descriptor with non-zero dimensions.
    const gifOk = bytes.length >= 16 && u16le(bytes, 6) > 0 && u16le(bytes, 8) > 0;
    return gifOk ? done('gif') : done('unknown');
  }

  // RIFF containers: declared RIFF size and the first chunk must
  // be structurally plausible (a size-0 RIFF header is forged).
  if (ascii(bytes, 0, 4) === 'RIFF' && bytes.length >= 20) {
    const riffSize = u32le(bytes, 4);
    const form = ascii(bytes, 8, 4);
    const chunk = ascii(bytes, 12, 4);
    if (form === 'WEBP' && (chunk === 'VP8 ' || chunk === 'VP8L' || chunk === 'VP8X')) {
      const chunkSize = u32le(bytes, 16);
      // RIFF size covers form type + chunk header + chunk data.
      return chunkSize > 0 && riffSize >= 12 + chunkSize
        ? done('webp') : done('unknown');
    }
    if (form === 'WAVE' && chunk === 'fmt ') {
      const fmtSize = u32le(bytes, 16);
      // RF64/streaming writers declare 0xFFFFFFFF; the fmt chunk
      // structure (size >= 16, channels present) still must hold.
      const wavOk = bytes.length >= 24 && fmtSize >= 16
        && u16le(bytes, 22) > 0
        && (riffSize >= 36 || riffSize === 0xffffffff);
      return wavOk ? done('wav') : done('unknown');
    }
    if (form === 'AVI ' && chunk === 'LIST') {
      const aviOk = bytes.length >= 24 && ascii(bytes, 20, 4) === 'hdrl'
        && riffSize >= 20;
      return aviOk ? done('avi') : done('unknown');
    }
    return done('unknown');
  }
  if (ascii(bytes, 0, 4) === 'RIFF') return done('unknown');

  // Audio.
  if (ascii(bytes, 0, 3) === 'ID3') {
    // ID3v2 header: version bytes not 0xFF, reserved flag bits
    // clear, synchsafe tag size (each byte < 0x80).
    const id3Ok = bytes.length >= 16 && bytes[3] !== 0xff && bytes[4] !== 0xff
      && (bytes[5] & 0x0f) === 0
      && bytes[6] < 0x80 && bytes[7] < 0x80 && bytes[8] < 0x80 && bytes[9] < 0x80;
    return id3Ok ? done('mp3', 'ID3 tag') : done('unknown');
  }
  // MPEG audio frame sync: 11 sync bits, version/layer/bitrate/
  // sample-rate fields all non-reserved.
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) {
    const version = (bytes[1] >> 3) & 0x3;
    const layer = (bytes[1] >> 1) & 0x3;
    const bitrate = (bytes[2] >> 4) & 0xf;
    const sampleRate = (bytes[2] >> 2) & 0x3;
    const frameOk = bytes.length >= 16 && version !== 0x1 && layer !== 0
      && bitrate !== 0 && bitrate !== 0xf && sampleRate !== 0x3;
    return frameOk ? done('mp3', 'MPEG audio frame sync') : done('unknown');
  }

  // Video containers.
  if (hasBytes(bytes, 0, [0x1a, 0x45, 0xdf, 0xa3])) {
    // EBML: WebM and Matroska share the header; the DocType ELEMENT
    // decides (batch 39). The old substring search over 4 KB read
    // whichever name appeared anywhere in the head — a file naming
    // both, or carrying 'webm' in unrelated bytes, was guessed.
    // No parseable DocType in the head slice is unmeasured.
    const docType = parseEbmlDocType(bytes);
    if (docType === 'webm') return done('webm', 'EBML DocType webm');
    if (docType === 'matroska') return done('mkv', 'EBML DocType matroska');
    return done('unknown');
  }
  if (hasBytes(bytes, 0, [0x00, 0x00, 0x01, 0xba]) || hasBytes(bytes, 0, [0x00, 0x00, 0x01, 0xb3])) {
    return bytes.length >= 16
      ? done('mpeg', 'MPEG program/elementary stream') : done('unknown');
  }
  // ISO-BMFF: [size:4]['ftyp'][major brand:4][minor:4][compat...].
  // The ftyp/styp box must be structurally plausible: size 0 (box
  // extends to EOF) is invalid for ftyp, size must cover major +
  // minor + whole compatible-brand entries, and the head must
  // actually carry major + minor. A forged 12-byte header with
  // box size 0 reads unknown, never MP4.
  if (bytes.length >= 12 && (ascii(bytes, 4, 4) === 'ftyp' || ascii(bytes, 4, 4) === 'styp')) {
    const boxSize = u32be(bytes, 0);
    let brand: string | null = null;
    if (boxSize === 1) {
      // 64-bit largesize follows the type; brand sits after it.
      const largeHigh = bytes.length >= 16 ? u32be(bytes, 8) : 0;
      const largeLow = bytes.length >= 16 ? u32be(bytes, 12) : 0;
      if (bytes.length >= 32 && (largeHigh > 0 || largeLow >= 32)) {
        brand = ascii(bytes, 16, 4);
      }
    } else if (boxSize >= 16 && (boxSize - 16) % 4 === 0 && bytes.length >= 16) {
      brand = ascii(bytes, 8, 4);
    }
    if (brand === null || !printableAscii(brand)) return done('unknown');
    if (MOV_BRANDS.has(brand)) return done('mov', `ftyp brand "${brand.trim()}"`);
    if (HEIC_BRANDS.has(brand)) return done('heic', `ftyp brand "${brand}"`);
    if (MP4_BRANDS.has(brand)) return done('mp4', `ftyp brand "${brand.trim()}"`);
    // Unknown BMFF brand: still BMFF family, but do not guess MP4 vs MOV.
    return done('mp4', `ftyp brand "${brand}" (unlisted BMFF brand — MP4-family assumed, ffprobe to confirm)`);
  }
  // Legacy QuickTime atoms at offset 4 (mdat/moov/wide/free/skip/pnot).
  if (bytes.length >= 8 && ['mdat', 'moov', 'wide', 'pnot'].includes(ascii(bytes, 4, 4))) {
    const boxSize = u32be(bytes, 0);
    // Size 0 = extends to EOF and size 1 = largesize are legitimate
    // for mdat-style atoms; sizes 2-7 cannot cover the box header.
    const atomOk = boxSize === 0 || boxSize >= 8
      ? !(boxSize === 1 && bytes.length < 16)
      : false;
    return atomOk
      ? done('mov', `QuickTime atom "${ascii(bytes, 4, 4)}"`) : done('unknown');
  }
  return done('unknown');
}

/**
 * Extensions each sniffed family may legitimately arrive under.
 * Frozen (record and every array): runtime mutation — pushing
 * '.mp4' onto pdf — must never let a renamed file pass intake.
 */
export const FAMILY_EXTENSIONS: Record<Exclude<SniffedFamily, 'unknown'>, readonly string[]> = Object.freeze({
  mp4: Object.freeze(['.mp4', '.m4v', '.3gp', '.mov']),
  mov: Object.freeze(['.mov', '.mp4']),
  webm: Object.freeze(['.webm', '.mkv']),
  mkv: Object.freeze(['.mkv', '.webm']),
  avi: Object.freeze(['.avi']),
  mpeg: Object.freeze(['.mpeg', '.mpg']),
  mp3: Object.freeze(['.mp3']),
  wav: Object.freeze(['.wav']),
  png: Object.freeze(['.png']),
  jpg: Object.freeze(['.jpg', '.jpeg']),
  webp: Object.freeze(['.webp']),
  gif: Object.freeze(['.gif']),
  heic: Object.freeze(['.heic', '.heif']),
  pdf: Object.freeze(['.pdf']),
  zip: Object.freeze(['.zip']),
  executable: Object.freeze([]),
});


/** Getter-safe field snapshot (batch 96): never invoke accessors. */
function snapGateField(
  obj: unknown, key: string,
): { value: unknown; corrupt: boolean } {
  if (typeof obj !== 'object' || obj === null) {
    return { value: undefined, corrupt: false };
  }
  try {
    let cur: object | null = obj as object;
    for (let depth = 0; cur && depth < 6; depth++) {
      const desc = Object.getOwnPropertyDescriptor(cur, key);
      if (desc) {
        return 'value' in desc
          ? { value: desc.value, corrupt: false }
          : { value: undefined, corrupt: true };
      }
      cur = Object.getPrototypeOf(cur) as object | null;
    }
  } catch { return { value: undefined, corrupt: true }; }
  return { value: undefined, corrupt: false };
}

/**
 * Penultimate-extension tokens that make a name a double
 * extension (x.exe.mp4): known executable/archive/document/
 * script/media extensions hiding under a media suffix. A dotted
 * basename whose penultimate token is not a known extension
 * (my.holiday.clip.mp4) keeps its single media extension.
 */
const DOUBLE_EXTENSION_TOKENS = new Set([
  'exe', 'dll', 'scr', 'bat', 'cmd', 'com', 'msi', 'jar', 'apk',
  'sh', 'ps1', 'js', 'mjs', 'html', 'htm', 'php', 'asp', 'jsp',
  'rb', 'py', 'pl', 'cgi', 'svg', 'xml', 'zip', 'rar', '7z',
  'tar', 'gz', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt',
  'pptx', 'dmg', 'iso', 'bin', 'dat', 'tmp', 'lnk', 'reg',
  'vbs', 'mp4', 'm4v', '3gp', 'mov', 'webm', 'mkv', 'avi',
  'mpeg', 'mpg', 'mp3', 'wav', 'png', 'jpg', 'jpeg', 'webp',
  'gif', 'heic', 'heif',
]);

/**
 * Second container signature inside a recognised media head
 * (polyglot). ZIP/PDF/ELF signatures screen every media family;
 * a second image signature screens image primaries. JPEG/MP4
 * cover-art thumbnails are not screened (legit metadata), and
 * 2-byte MZ is too common in compressed data to judge.
 */
function secondSignature(
  bytes: Uint8Array, primary: SniffedFamily,
): string | null {
  const media: SniffedFamily[] = [
    'mp4', 'mov', 'webm', 'mkv', 'avi', 'mpeg', 'mp3', 'wav',
    'png', 'jpg', 'webp', 'gif', 'heic',
  ];
  if (!media.includes(primary)) return null;
  const head = bytes.subarray(0, SNIFF_HEAD_BYTES);
  const contains = (sig: readonly number[], from = 1): boolean => {
    outer: for (let i = from; i + sig.length <= head.length; i++) {
      for (let j = 0; j < sig.length; j++) {
        if (head[i + j] !== sig[j]) continue outer;
      }
      return true;
    }
    return false;
  };
  if (contains([0x50, 0x4b, 0x03, 0x04])
    || contains([0x50, 0x4b, 0x05, 0x06])) return 'ZIP archive';
  if (contains([0x25, 0x50, 0x44, 0x46, 0x2d])) return 'PDF document';
  if (contains([0x7f, 0x45, 0x4c, 0x46])) return 'ELF executable';
  const imagePrimary = ['png', 'jpg', 'webp', 'gif', 'heic'].includes(primary);
  if (imagePrimary) {
    if (primary !== 'png'
      && contains([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
      return 'PNG image';
    }
    if (primary !== 'gif'
      && (contains([0x47, 0x49, 0x46, 0x38, 0x37, 0x61])
        || contains([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))) {
      return 'GIF image';
    }
  }
  return null;
}

export interface SniffIntakeGate {
  /** False = do not accept/stage/spend quota on this file. */
  allowed: boolean;
  sniff: ContentSniff;
  blocks: string[];
  warns: string[];
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

/**
 * Intake gate over sniffed content vs the claimed filename.
 *  - Recognised family whose extensions do not include the claimed
 *    extension blocks in every mode (renamed file).
 *  - Unknown signature is unmeasured: agency blocks, personal warns
 *    disclosed (ffprobe verification owed either way).
 *  - No head bytes supplied at all is also unmeasured, same handling —
 *    absence of a sniff is never a pass.
 */
export function sniffGateForUpload(input: {
  filename: string;
  headBytes?: Uint8Array | null;
  mode?: 'personal' | 'agency';
}): SniffIntakeGate {
  // Null/corrupt input blocks intake; it never throws and never
  // echoes caller-supplied filename text (phone/newline/invisible
  // filenames previously landed verbatim in block messages).
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    const blocks = ['content sniff input is corrupt — intake blocked, content unmeasured'];
    return {
      allowed: false, sniff: sniffContent(new Uint8Array(0)), blocks, warns: [],
      disclosure: `Blocked: ${blocks[0]}`,
      approvalRequired: true, autoPublish: false,
    };
  }
  // Batch 96: snapshot fields getter-safely — a throwing
  // filename/headBytes/mode getter blocks intake generic, never
  // throws echoing the getter's error text.
  const filenameSnap = snapGateField(input, 'filename');
  const headSnap = snapGateField(input, 'headBytes');
  const modeSnap = snapGateField(input, 'mode');
  const inputCorrupt = filenameSnap.corrupt || headSnap.corrupt || modeSnap.corrupt;
  const headBytes = headSnap.corrupt ? null
    : headSnap.value as Uint8Array | null | undefined;
  // Batch 39: mode must be exactly 'personal' | 'agency' (absent =
  // agency). A typo ('Agency') previously fell into the personal
  // branch and ALLOWED unknown bytes; corrupt mode now blocks
  // intake outright — personal leniency is never reached by typo.
  const modeRaw = modeSnap.corrupt ? 'corrupt' : modeSnap.value;
  const modeCorrupt = modeRaw !== undefined && modeRaw !== 'personal' && modeRaw !== 'agency';
  const mode: 'personal' | 'agency' = modeRaw === 'personal' ? 'personal' : 'agency';
  const filename = !filenameSnap.corrupt && typeof filenameSnap.value === 'string'
    ? filenameSnap.value : '';
  const name = filename.trim().toLowerCase();
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
  // Only a plain extension token may be echoed; anything else
  // (phone digits, newlines, invisibles) reads generically.
  const extLabel = /^\.[a-z]{1,10}$/.test(ext) || ext === '.3gp' ? ext : '(unrecognised extension)';
  // Batch 96: non-empty basename + single media extension — an
  // empty-basename name ('.mp4') and a dangerous double
  // extension ('x.exe.mp4') previously allowed in agency.
  const basename = ext ? name.slice(0, name.length - ext.length) : name;
  const penultimate = basename.includes('.')
    ? basename.slice(basename.lastIndexOf('.') + 1) : '';
  const filenameShapeCorrupt = !basename.replace(/[\s.]/g, '')
    || DOUBLE_EXTENSION_TOKENS.has(penultimate);
  const filenameCorrupt = filenameSnap.corrupt || !filename.trim()
    || filename.length > 255 || filenameShapeCorrupt
    || /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}/\\]/u.test(filename);
  const blocks: string[] = [];
  const warns: string[] = [];
  if (modeCorrupt) {
    blocks.push('content sniff mode is corrupt — intake blocked; personal-mode leniency is never reached by typo');
  }
  if (filenameCorrupt) {
    blocks.push('upload filename is missing or corrupt — intake blocked');
  }
  if (inputCorrupt) {
    blocks.push('content sniff input is corrupt/unreadable — intake blocked, content unmeasured');
  }
  let headLength = 0;
  try {
    headLength = headBytes instanceof Uint8Array ? headBytes.length : 0;
  } catch { headLength = 0; }
  const headCorrupt = headSnap.corrupt
    || (headBytes !== undefined && headBytes !== null
      && !(headBytes instanceof Uint8Array));
  if (headCorrupt) blocks.push('head bytes are corrupt — content unmeasured, intake blocked');

  if (!headBytes || headCorrupt || headLength === 0) {
    const sniff = sniffContent(new Uint8Array(0));
    const msg = 'content sniff unmeasured for the uploaded file: no leading bytes were inspected, so the file content is not verified media (extension/MIME agreement is not content proof)';
    if (mode === 'agency') blocks.push(msg); else warns.push(`${msg} — ffprobe verification owed before agency use`);
    return {
      allowed: blocks.length === 0, sniff, blocks, warns,
      disclosure: [...blocks.map((b) => `Blocked: ${b}`), ...warns.map((w) => `Warning: ${w}`)].join(' '),
      approvalRequired: true, autoPublish: false,
    };
  }

  const sniff = sniffContent(headBytes);
  // Batch 39: an unlisted BMFF brand is unmeasured, not assumed
  // MP4 — agency blocks pending ffprobe, personal warns disclosed.
  const unlistedBrand = /unlisted BMFF brand/.test(sniff.detail ?? '');
  if (sniff.family === 'unknown' || unlistedBrand) {
    const msg = unlistedBrand
      ? `content sniff unmeasured for the uploaded file: ${sniff.detail} — family assumed, not measured; ffprobe verification is owed`
      : 'content sniff unmeasured for the uploaded file: leading bytes match no recognised container signature — renamed, corrupt or exotic container; not verified media';
    if (mode === 'agency') blocks.push(msg);
    else warns.push(`${msg} — allowed in personal mode only with ffprobe verification still owed`);
    if (unlistedBrand && sniff.family !== 'unknown' && !FAMILY_EXTENSIONS[sniff.family].includes(ext)) {
      blocks.push(
        `content sniff mismatch for the uploaded file: bytes are BMFF-family but the extension claims "${extLabel}" — renamed or corrupt file, intake blocked`,
      );
    }
  } else if (!FAMILY_EXTENSIONS[sniff.family].includes(ext)) {
    blocks.push(
      `content sniff mismatch for the uploaded file: bytes are ${sniff.family.toUpperCase()} (${sniff.kind})` +
      `${sniff.detail ? ` — ${sniff.detail}` : ''} but the extension claims "${extLabel}" — renamed or corrupt file, intake blocked`,
    );
  }
  // Batch 96: a bare ftyp header is not agency proof — the head
  // must cover the declared ftyp box plus the next box header
  // (a 16-byte head with a 24-byte ftyp box previously allowed
  // in agency). Short BMFF heads are unmeasured: agency blocks,
  // personal warns, ffprobe verification owed either way.
  try {
  if ((sniff.family === 'mp4' || sniff.family === 'mov'
      || sniff.family === 'heic') && headLength >= 12
    && (ascii(headBytes, 4, 4) === 'ftyp' || ascii(headBytes, 4, 4) === 'styp')) {
    const boxSize = u32be(headBytes, 0);
    const needed = boxSize === 1 ? 40
      : boxSize >= 16 && boxSize <= 1024 ? boxSize + 8 : 0;
    if (needed === 0 || headLength < needed) {
      const msg = 'content sniff unmeasured for the uploaded file: head bytes carry only a bare ftyp header, not the full ftyp box plus the next box header — not verified media; ffprobe verification is owed';
      if (mode === 'agency') blocks.push(msg);
      else warns.push(`${msg} — allowed in personal mode only with ffprobe verification still owed`);
    }
  }
  } catch {
    blocks.push('head bytes are corrupt/unreadable — content unmeasured, intake blocked');
  }
  // Batch 96: polyglot screen — a second container signature
  // inside a recognised media head (GIF/ZIP) blocks intake in
  // every mode, like a family mismatch; it never allows as the
  // plain primary family.
  try {
    const second = secondSignature(headBytes, sniff.family);
    if (second) {
      blocks.push(
        `content sniff polyglot for the uploaded file: bytes carry a ${sniff.family.toUpperCase()} signature and a second ${second} signature in the head — renamed or corrupt file, intake blocked`,
      );
    }
  } catch {
    blocks.push('head bytes are corrupt/unreadable — content unmeasured, intake blocked');
  }
  return {
    allowed: blocks.length === 0,
    sniff, blocks, warns,
    disclosure: [
      ...blocks.map((b) => `Blocked: ${b}`),
      ...warns.map((w) => `Warning: ${w}`),
      blocks.length === 0 && warns.length === 0 ? sniff.disclosure : '',
    ].filter(Boolean).join(' '),
    approvalRequired: true, autoPublish: false,
  };
}
