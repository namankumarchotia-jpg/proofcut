import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import { execFileSync } from 'child_process';
import {
  fetchPinnedHttps,
  stripSensitiveQueryParams,
  type DnsResolver,
  type PinnedConnector,
} from './dnsPin';
import { probeStagedUpload, removeProbeSidecar, type ProbeGateMode } from './batch31ProbeWiring';
import { fetchSearchApi, type SearchApiFetchResult } from './searchApiFetch';
import {
  operatorProxyConfigured, fakeIpPinBlock, fetchViaOperatorProxy,
} from './proxyEgress';
import type { FfprobeRunner } from './ffprobeVerify';
import type { AssetProvenance, CreatorWorkspace, ReelScene } from '../src/types/studio';
import { isSafeRemoteMediaUrl } from '../src/lib/audioProcessing';
import { auditRemoteMediaUrl } from '../src/lib/batch28Options';
import {
  ownerKeyUsable, ownerTextUnsafe, screenedOwnerText,
} from './ownerTextScreen';

/**
 * Batch 29: remote-media intake gate — legacy URL check AND the
 * strict batch-28 audit (localhost subdomains/trailing dot, CGNAT,
 * multicast, broadcast, credentials, non-https all block). A pass
 * means "no block in the URL text", never "safe to fetch".
 * Batch 31: the media download itself now goes through the DNS
 * pinned transport (server/dnsPin.ts fetchPinnedHttps) unless a
 * fetchImpl is injected (tests), which is disclosed as unpinned.
 * Batch 33: the Pixabay/Pexels/Openverse SEARCH calls take the same
 * pinned route (server/searchApiFetch.ts); injected fetch is
 * disclosed unpinned with fetchReady false, redirect hops are
 * re-validated, and keys never reach a note.
 */
function remoteMediaUrlAllowed(url: string): boolean {
  return isSafeRemoteMediaUrl(url) && auditRemoteMediaUrl(url).verdict !== 'block';
}
import {
  extractVisualSearchKeywords,
  normalizeLicenceLabel,
} from '../src/lib/mediaSourcing';
import {
  commercialAllowedForLicence,
  hasNoDerivativesTerm,
  hasNonCommercialTerm,
  type LicenceUseMode,
} from '../src/lib/licenceRules';
import {
  buildSceneStockQueries,
  decideStockShipOrFallback,
  partitionCandidatesByLicence,
  rankStockCandidates,
  type SceneVisualNeed,
  type StockVisionState,
} from './stockRelevance';
import {
  buildSceneVisualRecord,
  type AssetVerificationResult,
  type SceneVisualRecord,
} from '../src/lib/assetVerification';
import type { ReelRecipe } from '../src/lib/reelRecipe';
import {
  applyVisionRanking,
  scoreStockCandidatesWithVision,
  type VisionScore,
  type VisionScoringResult,
} from './stockVision';
import type { FocalPoint } from '../src/lib/compositionScore';
import { getSharedQuotaBudget } from './quotaBudget';
import { creatorMaterialRole, planCreatorLaneAssignments, visualShareSummary } from '../src/lib/creatorVisualLane';
import { decideProofCard } from '../src/lib/proofCard';
import {
  capTimeoutMs,
  createSourcingBudget,
  HOST_CLASS_YOUTUBE_DOWNLOAD,
  hostClassForUrl,
  isDownloadTimeoutError,
  raceWithBudget,
  SOURCING_PER_SCENE_YOUTUBE_BUDGET_MS,
  SOURCING_PREMISE_BUDGET_MS,
  type SourcingBudget,
} from './sourcingDeadline';
import { resolveYouTubeDownloadLane } from './videoSourcing';
import {
  resolveKeylessPacing,
  wikimediaFallbackQueries,
} from './keylessQueryLadder';

/**
 * Descriptive UA for the keyless providers (21 Dec 2026 smoke fix):
 * Wikimedia's UA policy throttles/blocks generic library-style
 * agents; name the tool and purpose. No contact address is
 * invented. Keyed providers keep their existing UA.
 */
export const KEYLESS_SEARCH_USER_AGENT =
  'ProofCut/0.1 (local creator studio; keyless stock image search; licence verbatim)';
const KEYLESS_SEARCH_HEADERS = {
  'User-Agent': KEYLESS_SEARCH_USER_AGENT,
  Accept: 'application/json',
};

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');
/**
 * Pixabay 24h search-cache file. Resolved per call (not at import)
 * so tests/CI can inject a hermetic temp file via
 * PROOFCUT_PIXABAY_CACHE_FILE — same seam as PROOFCUT_MEME_CACHE_FILE
 * in memeCard.ts. Without it, batch32/33 mock searches read/write the
 * operator's real data/cache file: a fresh entry cache-hits instead
 * of exercising the mock transport, and test queries fill the
 * 200-entry cap so real entries are sliced off on save.
 */
function pixabayCacheFile(): string {
  const override = process.env.PROOFCUT_PIXABAY_CACHE_FILE?.trim();
  return override
    ? path.resolve(override)
    : path.resolve(process.cwd(), 'data', 'cache', 'pixabay_search_cache.json');
}
const PIXABAY_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_MEDIA_DOWNLOAD_BYTES = 25 * 1024 * 1024; // 25 MB per downloaded clip/photo
/** Batch 14E: a pasted-URL Instagram pull is auto-assigned only within
 * this window after pulling (pull-then-generate); older pulls are
 * disclosed as stale rather than reused in every future reel. */
export const INSTAGRAM_PULL_FRESH_MS = 24 * 60 * 60 * 1000;

export interface StockCandidate {
  id: string;
  title: string;
  mediaUrl: string;
  sourcePageUrl: string;
  creatorCredit: string;
  provider:
    | 'Pixabay Video'
    | 'Pixabay Photo'
    | 'Openverse Image'
    | 'Wikimedia Image'
    | 'Pexels Video'
    | 'Pexels Photo'
    | 'Imgflip Meme';
  mediaType: 'video' | 'image';
  licence: string;
  tags: string[];
  /** Provider poster/thumbnail for vision scoring (batch 5C). */
  thumbnailUrl?: string;
}


/**
 * Batch 89: one screened candidate shape for every provider.
 * Title/credit/tags are bounded and screened (guarantee/phone/
 * clearance withheld generic), page/media URLs are https-only
 * and sensitive-free, and the licence is the per-hit label
 * verbatim or 'licence unknown' — never hard-coded cleared.
 */
const STOCK_PROVIDERS = new Set([
  'Pixabay Video', 'Pixabay Photo', 'Openverse Image', 'Wikimedia Image',
  'Pexels Video', 'Pexels Photo', 'Imgflip Meme',
]);
/**
 * 15 Dec 2026 sourcing fix: provider CDN URLs carry numeric asset
 * IDs (Flickr 5857581720_6882e1f38c_b.jpg, Pixabay/Pexels file IDs)
 * that the phone screen read as phone numbers, dropping every
 * Openverse candidate. A digit run inside an alphanumeric token
 * (letters/underscore present) is an asset ID, scrubbed before
 * screening; a pure-digit token still screens as phone-shaped,
 * and guarantee/clearance/credential/email text still blocks.
 */
export function mediaUrlTextUnsafe(value: unknown): boolean {
  if (typeof value !== 'string') return true;
  const scrubbed = value.replace(/[A-Za-z0-9_-]+/g, (token) =>
    /\d{7,}/.test(token) && /[A-Za-z_]/.test(token) ? 'asset' : token);
  return ownerTextUnsafe(scrubbed);
}
function httpsPageUrl(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || value.length > 500
    || mediaUrlTextUnsafe(value)) return fallback;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password
      ? value : fallback;
  } catch { return fallback; }
}
function hitLicence(hit: Record<string, unknown>): string {
  const raw = typeof hit.licence === 'string' ? hit.licence
    : typeof hit.license === 'string' ? hit.license : '';
  // Verbatim per-hit label, screened; absent/corrupt = unknown.
  return screenedOwnerText(raw, 200, 'licence unknown');
}
function screenedTags(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw.slice(0, 50)
    : typeof raw === 'string' ? raw.split(',').slice(0, 50) : [];
  const out: string[] = [];
  for (const t of list) {
    const name = typeof t === 'string' ? t
      : t && typeof t === 'object'
        && typeof (t as Record<string, unknown>).name === 'string'
        ? (t as Record<string, unknown>).name as string : '';
    const clean = screenedOwnerText(name, 60, '');
    if (clean) out.push(clean);
    if (out.length >= MAX_STOCK_TAGS) break;
  }
  return out;
}
function screenedCandidate(raw: unknown): StockCandidate | null {
  try {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const c = raw as Record<string, unknown>;
    if (typeof c.provider !== 'string' || !STOCK_PROVIDERS.has(c.provider)
      || (c.mediaType !== 'video' && c.mediaType !== 'image')
      || typeof c.mediaUrl !== 'string'
      || !remoteMediaUrlAllowed(c.mediaUrl)
      || mediaUrlTextUnsafe(c.mediaUrl)) return null;
    const id = screenedOwnerText(
      typeof c.id === 'string' || typeof c.id === 'number'
        ? String(c.id) : '', 80, 'unknown-asset');
    return {
      id,
      title: screenedOwnerText(c.title, 110, 'Stock asset (untitled)'),
      mediaUrl: c.mediaUrl,
      sourcePageUrl: httpsPageUrl(c.sourcePageUrl, c.mediaUrl),
      creatorCredit: screenedOwnerText(c.creatorCredit, 80, 'Unknown creator'),
      provider: c.provider as StockCandidate['provider'],
      mediaType: c.mediaType,
      licence: screenedOwnerText(c.licence, 200, 'licence unknown'),
      tags: screenedTags(c.tags),
      thumbnailUrl: typeof c.thumbnailUrl === 'string'
        && remoteMediaUrlAllowed(c.thumbnailUrl)
        && !mediaUrlTextUnsafe(c.thumbnailUrl) ? c.thumbnailUrl : undefined,
    };
  } catch { return null; }
}
function cleanStockQuery(query: unknown, fallback: string): string | null {
  if (typeof query !== 'string') return null;
  const q = screenedOwnerText(query, 90, '');
  return q || fallback;
}

interface PixabayCacheEntry {
  cachedAt: number;
  items: StockCandidate[];
}

let pixabayCacheMem: Record<string, PixabayCacheEntry> | null = null;
/** File pixabayCacheMem was loaded from / last saved to. The memo is
 * only valid for that file: if PROOFCUT_PIXABAY_CACHE_FILE changes
 * mid-process (test files share one bun process), reload instead of
 * serving another file's entries. */
let pixabayCacheMemFile: string | null = null;

/** Batch 89 (batch88 hunt #3): provider-hit bounds + cache clock. */
export const MAX_STOCK_HITS = 12;
export const MAX_STOCK_TAGS = 5;
function cacheEntryFresh(entry: unknown): entry is PixabayCacheEntry {
  if (!entry || typeof entry !== 'object') return false;
  const e = entry as Record<string, unknown>;
  const now = Date.now();
  // A forged future cachedAt (2999) is never fresh.
  return typeof e.cachedAt === 'number' && Number.isFinite(e.cachedAt)
    && e.cachedAt <= now + 5 * 60_000
    && now - e.cachedAt < PIXABAY_CACHE_TTL_MS
    && Array.isArray(e.items);
}
function loadPixabayCache(file: string): Record<string, PixabayCacheEntry> {
  if (pixabayCacheMem && pixabayCacheMemFile === file) return pixabayCacheMem;
  try {
    if (fs.existsSync(file)
      && fs.statSync(file).size <= 5_000_000) {
      const parsed: unknown = JSON.parse(
        fs.readFileSync(file, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const clean: Record<string, PixabayCacheEntry> = {};
        for (const [k, v] of Object.entries(
          parsed as Record<string, unknown>).slice(0, 200)) {
          if (cacheEntryFresh(v)) {
            clean[k] = { cachedAt: v.cachedAt, items: v.items
              .slice(0, MAX_STOCK_HITS)
              .map((it) => screenedCandidate(it))
              .filter((it): it is StockCandidate => it !== null) };
          }
        }
        pixabayCacheMem = clean;
        pixabayCacheMemFile = file;
        return pixabayCacheMem;
      }
    }
  } catch {
    // ignore corrupt cache and recreate cleanly
  }
  pixabayCacheMem = {};
  pixabayCacheMemFile = file;
  return pixabayCacheMem;
}

function savePixabayCache(
  cache: Record<string, PixabayCacheEntry>,
  file: string,
): void {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // Prune expired entries so cache stays small
    const cleaned: Record<string, PixabayCacheEntry> = {};
    for (const [k, v] of Object.entries(cache).slice(0, 200)) {
      if (cacheEntryFresh(v)) {
        cleaned[k] = { cachedAt: v.cachedAt,
          items: v.items.slice(0, MAX_STOCK_HITS) };
      }
    }
    pixabayCacheMem = cleaned;
    pixabayCacheMemFile = file;
    fs.writeFileSync(file, JSON.stringify(cleaned));
  } catch {
    // non-fatal cache write error
  }
}

function getPixabayKey(): string | null {
  const raw = process.env.PIXABAY_API_KEY?.trim();
  // Placeholder-shaped values (changeme etc.) read needs_key.
  return ownerKeyUsable(raw) ? raw : null;
}

/**
 * Verifies whether an asset's mediaUrl actually exists on local disk (or is a valid data URI).
 * Prevents broken placeholder URLs like `/src/assets/images/...` from passing visual checks.
 */
/**
 * Batch 32 diff-review: creatorId is joined into DATA_ROOT paths in
 * this module, so it must be one plain path segment. Anything with a
 * separator / dot-segment fails closed instead of escaping the
 * creators root (workspace ids are slugs: creator_workspace etc.).
 */
function isSafeCreatorId(creatorId: string): boolean {
  // Batch43: "..." / dot-leading / ".." segments never choose a dir.
  return (
    typeof creatorId === 'string' &&
    creatorId.length <= 120 &&
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(creatorId) &&
    !creatorId.includes('..')
  );
}
const INVISIBLE_RE = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/g;
/** Exact one filename segment; traversal/subpath/encoded names are
 * never basename-laundered into the media dir (batch43 hunt #2). */
function exactFilename(rest: string): string | null {
  if (!rest || /[/\\%]/.test(rest) || rest === '.' || rest === '..'
    || INVISIBLE_RE.test(rest)) return null;
  INVISIBLE_RE.lastIndex = 0;
  return rest;
}
function publicCandidate(mediaUrl: string): string | null {
  if (/\\|%/.test(mediaUrl) || INVISIBLE_RE.test(mediaUrl)) { INVISIBLE_RE.lastIndex = 0; return null; }
  INVISIBLE_RE.lastIndex = 0;
  const segments = mediaUrl.replace(/^\/+/, '').split('/');
  if (segments.some((seg) => seg === '..' || seg === '.' || seg === '')) return null;
  const candidate = path.resolve(PUBLIC_ROOT, ...segments);
  return candidate.startsWith(PUBLIC_ROOT + path.sep) ? candidate : null;
}

export function localAssetFileExists(creatorId: string, mediaUrl?: string): boolean {
  if (!isSafeCreatorId(creatorId)) return false;
  if (!mediaUrl || typeof mediaUrl !== 'string') return false;
  if (mediaUrl.startsWith('data:')) {
    // Batch43: a data URI "exists" only if it decodes to real
    // image bytes matching its mime (>=1024 bytes, not header-only).
    const m = mediaUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!m) return false;
    try {
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length < 1024 || buf.toString('base64').replace(/=+$/, '') !== m[2].replace(/=+$/, '')) return false;
      const mime = m[1] === 'jpg' ? 'jpeg' : m[1];
      const sniffed = buf[0] === 0xff && buf[1] === 0xd8 ? 'jpeg'
        : buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG' ? 'png'
        : buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP' ? 'webp'
        : /^GIF8[79]a$/.test(buf.toString('ascii', 0, 6)) ? 'gif' : null;
      return sniffed === mime;
    } catch { return false; }
  }

  const folderPrefixes: Array<{ prefix: string; subDir: string }> = [
    { prefix: `/api/creators/${creatorId}/media/`, subDir: 'media' },
    { prefix: `/api/creators/${creatorId}/videos/`, subDir: 'videos' },
    // Batch 9: creator stills registered under images/ verified as
    // path_mismatch here and were silently dropped from the lane
    // (serverRender.resolveLocalMediaFile already knew this prefix).
    { prefix: `/api/creators/${creatorId}/images/`, subDir: 'images' },
    { prefix: `/api/creators/${creatorId}/audio/`, subDir: 'audio' },
  ];

  for (const { prefix, subDir } of folderPrefixes) {
    if (mediaUrl.startsWith(prefix)) {
      const fname = exactFilename(mediaUrl.slice(prefix.length));
      if (!fname) return false;
      const baseDir = path.resolve(DATA_ROOT, creatorId, subDir);
      const candidate = path.resolve(baseDir, fname);
      try {
        // Batch 89: symlink escapes never count as existing.
        if (candidate.startsWith(baseDir + path.sep)
          && fs.existsSync(candidate) && fs.existsSync(baseDir)
          && fs.realpathSync(candidate)
            .startsWith(fs.realpathSync(baseDir) + path.sep)) {
          return fs.statSync(candidate).size > 256;
        }
      } catch {
        return false;
      }
      return false;
    }
  }

  if (mediaUrl.startsWith('/')) {
    const candidate = publicCandidate(mediaUrl);
    if (!candidate) return false;
    try {
      if (fs.existsSync(candidate) && fs.existsSync(PUBLIC_ROOT)
        && fs.realpathSync(candidate)
          .startsWith(fs.realpathSync(PUBLIC_ROOT) + path.sep)) {
        return fs.statSync(candidate).size > 256;
      }
    } catch {
      return false;
    }
  }

  return false;
}

/** Resolves a recorded mediaUrl to its on-disk path, or null when it is not a local file. */
export function resolveMediaPath(creatorId: string, mediaUrl?: string): string | null {
  if (!isSafeCreatorId(creatorId)) return null;
  if (!mediaUrl || typeof mediaUrl !== 'string') return null;
  if (mediaUrl.startsWith('data:')) return null;
  const folderPrefixes: Array<{ prefix: string; subDir: string }> = [
    { prefix: `/api/creators/${creatorId}/media/`, subDir: 'media' },
    { prefix: `/api/creators/${creatorId}/videos/`, subDir: 'videos' },
    // Batch 9: see localAssetFileExists — images/ creator stills must
    // resolve here or verifyAssetRecord drops them from the lane.
    { prefix: `/api/creators/${creatorId}/images/`, subDir: 'images' },
    { prefix: `/api/creators/${creatorId}/audio/`, subDir: 'audio' },
  ];
  for (const { prefix, subDir } of folderPrefixes) {
    if (mediaUrl.startsWith(prefix)) {
      const fname = exactFilename(mediaUrl.slice(prefix.length));
      if (!fname) return null;
      const baseDir = path.resolve(DATA_ROOT, creatorId, subDir);
      const candidate = path.resolve(baseDir, fname);
      if (!candidate.startsWith(baseDir + path.sep)) return null;
      // Batch 89: an existing symlinked file/dir escaping the
      // creator root resolves to null, never to the target.
      try {
        if (fs.existsSync(candidate) && fs.existsSync(baseDir)
          && !fs.realpathSync(candidate)
            .startsWith(fs.realpathSync(baseDir) + path.sep)) return null;
      } catch { return null; }
      return candidate;
    }
  }
  if (mediaUrl.startsWith('/')) {
    const candidate = publicCandidate(mediaUrl);
    if (!candidate) return null;
    try {
      if (fs.existsSync(candidate) && fs.existsSync(PUBLIC_ROOT)
        && !fs.realpathSync(candidate)
          .startsWith(fs.realpathSync(PUBLIC_ROOT) + path.sep)) return null;
    } catch { return null; }
    return candidate;
  }
  return null;
}

function sniffMediaKind(buf: Buffer, expected: 'video' | 'image'): boolean {
  if (buf.length < 12) return false;
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return expected === 'image';
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return expected === 'image';
  // WebP: RIFF....WEBP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return expected === 'image';
  }
  // GIF (batch43: real image brand, previously false-negative)
  if (/^GIF8[79]a$/.test(buf.toString('ascii', 0, 6))) return expected === 'image';
  // WebM/EBML
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return expected === 'video';
  // MP4/MOV: 'ftyp' at offset 4 with a VIDEO brand (M4A audio etc.
  // never verifies as video); AVIF brand is an image.
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buf.toString('ascii', 8, 12);
    if (brand === 'avif' || brand === 'avis') return expected === 'image';
    const VIDEO_BRANDS = new Set(['isom', 'iso2', 'iso5', 'iso6', 'avc1',
      'mp41', 'mp42', 'dash', 'M4V ', 'mp4v', '3gp4', '3gp5', 'qt  ']);
    return VIDEO_BRANDS.has(brand) && expected === 'video';
  }
  return false;
}

/**
 * Strict on-disk verification for one downloaded file: exists, bounded
 * size, and structurally decodable. Batch 89 (batch88 hunt #3):
 * header-only files (magic bytes + padding, no structural tail)
 * never verify ok/decodeChecked; symlinks are refused; an optional
 * confineRoot realpath-confines the file. Video still ffprobes when
 * available; image structure is magic + tail (JPEG EOI, PNG IEND,
 * WebP RIFF size, GIF trailer, AVIF brand).
 */
export function verifyAssetOnDisk(
  filePath: string, kind: 'video' | 'image',
  opts?: { confineRoot?: string },
): AssetVerificationResult {
  const checkedAt = new Date().toISOString();
  const fail = (bytes: number, reason: AssetVerificationResult['reason'],
    decodeChecked = false): AssetVerificationResult =>
    ({ ok: false, bytes, kind: kind === 'image' ? 'image' : 'video',
      reason, checkedAt, decodeChecked });
  if (typeof filePath !== 'string' || !filePath || filePath.length > 1000
    || filePath.includes('\0')
    || (kind !== 'video' && kind !== 'image')) {
    return fail(0, 'path_mismatch');
  }
  let stat: fs.Stats;
  try {
    const lst = fs.lstatSync(filePath);
    if (lst.isSymbolicLink() || !lst.isFile()) {
      return fail(0, 'path_mismatch');
    }
    if (opts?.confineRoot) {
      const root = fs.realpathSync(opts.confineRoot);
      const real = fs.realpathSync(filePath);
      if (!real.startsWith(root + path.sep)) return fail(0, 'path_mismatch');
    }
    stat = lst;
  } catch {
    return fail(0, 'missing');
  }
  if (stat.size <= 0) return fail(stat.size, 'size_0');
  if (stat.size < 1024 || stat.size > MAX_MEDIA_DOWNLOAD_BYTES) {
    return fail(stat.size, 'decode_failed', true);
  }
  let head: Buffer; let tail: Buffer;
  try {
    const fd = fs.openSync(filePath, 'r');
    head = Buffer.alloc(16);
    fs.readSync(fd, head, 0, 16, 0);
    tail = Buffer.alloc(16);
    fs.readSync(fd, tail, 0, 16, stat.size - 16);
    fs.closeSync(fd);
  } catch {
    return fail(stat.size, 'decode_failed');
  }
  if (!sniffMediaKind(head, kind)) return fail(stat.size, 'decode_failed', true);
  if (kind === 'image') {
    const structural =
      // JPEG: SOI ... EOI
      (head[0] === 0xff && head[1] === 0xd8
        && tail[14] === 0xff && tail[15] === 0xd9)
      // PNG: signature ... IEND chunk type + CRC at the very end
      || (head[0] === 0x89 && head.toString('ascii', 1, 4) === 'PNG'
        && tail.toString('ascii', 8, 12) === 'IEND')
      // WebP: RIFF size field must match the file size
      || (head.toString('ascii', 0, 4) === 'RIFF'
        && head.toString('ascii', 8, 12) === 'WEBP'
        && head.readUInt32LE(4) === stat.size - 8)
      // GIF: header ... trailer byte
      || (/^GIF8[79]a$/.test(head.toString('ascii', 0, 6))
        && tail[15] === 0x3b)
      // AVIF brand (ftyp) — container brand is the structure check
      || (head.toString('ascii', 4, 8) === 'ftyp'
        && ['avif', 'avis'].includes(head.toString('ascii', 8, 12)));
    if (!structural) return fail(stat.size, 'decode_failed', true);
    return { ok: true, bytes: stat.size, kind, reason: 'ok',
      checkedAt, decodeChecked: true };
  }
  // ffprobe when available (video): proves the container decodes.
  try {
    execFileSync('ffprobe', ['-v', 'error', '-show_entries',
      'format=duration', '-of', 'csv=p=0', filePath], {
      timeout: 10_000, maxBuffer: 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, bytes: stat.size, kind, reason: 'ok',
      checkedAt, decodeChecked: true };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      // No ffprobe: signature only — decode NOT checked, and the
      // record must not claim it was. ok stays true for the
      // download lane; buildVerifiedSceneRecord requires
      // decodeChecked, so verifiedAt is withheld in that case.
      return { ok: true, bytes: stat.size, kind, reason: 'ok',
        checkedAt, decodeChecked: false };
    }
    return fail(stat.size, 'decode_failed', true);
  }
}

/** Verifies a recorded mediaUrl on disk using the same check the writer used. */
export function verifyAssetRecord(
  creatorId: string,
  mediaUrl: string | undefined,
  kind: 'video' | 'image'
): AssetVerificationResult {
  const filePath = resolveMediaPath(creatorId, mediaUrl);
  if (!filePath) {
    return {
      ok: false,
      bytes: 0,
      kind,
      reason: mediaUrl ? 'path_mismatch' : 'missing',
      checkedAt: new Date().toISOString(),
      decodeChecked: false,
    };
  }
  const confineRoot = filePath.startsWith(PUBLIC_ROOT + path.sep)
    ? PUBLIC_ROOT : DATA_ROOT;
  return verifyAssetOnDisk(filePath, kind, { confineRoot });
}

/**
 * Builds the per-scene visual record. Batch 89: verification is
 * RECOMPUTED from disk here — a caller-supplied (forged)
 * verification never self-verifies, checkedAt/bytes come from
 * the recompute, sceneIndex is bounded, page/media URLs are
 * https-or-local-exact and screened, licence/author are screened
 * verbatim (restrictive labels stay, clearance claims withheld).
 */
export function buildVerifiedSceneRecord(input: {
  sceneIndex: number;
  asset: AssetProvenance;
  verification: AssetVerificationResult;
}): SceneVisualRecord {
  let raw: Record<string, unknown> = {};
  let asset: Record<string, unknown> = {};
  try {
    raw = (input && typeof input === 'object'
      ? input : {}) as Record<string, unknown>;
    asset = (raw.asset && typeof raw.asset === 'object'
      ? raw.asset : {}) as Record<string, unknown>;
    // Touch fields inside the try so throwing getters fail closed.
    void raw.sceneIndex; void asset.mediaKind; void asset.mediaUrl;
    void asset.sourcePageUrl; void asset.licence;
    void asset.creatorCredit; void asset.id;
  } catch {
    raw = {}; asset = {};
  }
  const mediaType = asset.mediaKind === 'image' ? 'image' : 'video';
  const mediaUrl = typeof asset.mediaUrl === 'string' ? asset.mediaUrl : '';
  // Recompute from the local file the asset actually points at.
  let verification: AssetVerificationResult = {
    ok: false, bytes: 0, kind: mediaType, reason: 'not_checked',
    checkedAt: new Date().toISOString(), decodeChecked: false,
  };
  const creatorMatch = /^\/api\/creators\/([^/]+)\//.exec(mediaUrl);
  if (creatorMatch) {
    verification = verifyAssetRecord(creatorMatch[1], mediaUrl, mediaType);
  } else if (mediaUrl.startsWith('/') && !mediaUrl.startsWith('//')) {
    verification = verifyAssetRecord('public', mediaUrl, mediaType);
  }
  const trulyVerified = verification.ok === true
    && verification.decodeChecked === true
    && verification.reason === 'ok'
    && verification.bytes >= 1024
    && verification.bytes <= MAX_MEDIA_DOWNLOAD_BYTES;
  if (!trulyVerified && verification.ok) {
    verification = { ...verification, ok: false, reason: 'not_checked' };
  }
  const cleanLocalOrHttps = (value: unknown): string => {
    if (typeof value !== 'string' || value.length > 500
      || mediaUrlTextUnsafe(value)) return '';
    if (value.startsWith('/api/creators/')
      || (value.startsWith('/') && !value.startsWith('//'))) {
      return value.split(/[\\/]/).includes('..') || value.includes('%')
        ? '' : value;
    }
    return httpsPageUrl(value, '');
  };
  const sceneIndex = Number.isInteger(raw.sceneIndex)
    && (raw.sceneIndex as number) >= 0 && (raw.sceneIndex as number) <= 63
    ? raw.sceneIndex as number : 0;
  const record = buildSceneVisualRecord({
    sceneIndex,
    mediaType,
    assetId: screenedOwnerText(asset.id, 80, 'unknown-asset'),
    cachePath: cleanLocalOrHttps(asset.mediaUrl),
    bytes: verification.bytes,
    sourceUrl: cleanLocalOrHttps(asset.mediaUrl),
    pageUrl: httpsPageUrl(asset.sourcePageUrl, ''),
    licence: screenedOwnerText(asset.licence, 200, 'licence unknown'),
    author: screenedOwnerText(asset.creatorCredit, 80, ''),
    verification,
  });
  return { ...record, verification,
    verifiedAt: trulyVerified ? verification.checkedAt : '' };
}

export interface StockSearchOptions {
  /** Batch 12A: overall sourcing deadline + circuit breaker. */
  sourcingBudget?: SourcingBudget;
  /**
   * Injectable fetch (tests). Batch 33: when supplied the search is
   * UNPINNED and disclosed via onNote; when absent the search goes
   * through the DNS-pinned transport (fetchSearchApi) — search APIs
   * get the same pinning batch 31 gave media downloads.
   */
  fetchImpl?: typeof fetch;
  /** Batch 33: injectable DNS resolver / pinned connector for searches (tests). */
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
  /**
   * Batch 14E: disclosure sink for a search that returns [] without
   * searching (missing key, HTTP failure, tripped host class).
   * Previously those paths were indistinguishable from "searched,
   * found nothing" in the run record — a silent rung skip.
   */
  onNote?: (note: string) => void;
}

/**
 * Batch 12A search guard: returns the host class when the search may
 * run, or null when the deadline is spent / that class already hung
 * once this run (skip fast, disclosed via the budget notes).
 */
function searchHostClassOrSkip(
  budget: SourcingBudget | undefined,
  hostClass: string,
  onNote?: (note: string) => void
): string | null {
  if (budget?.isTripped(hostClass)) {
    onNote?.(
      `${hostClass} search skipped — that host class timed out earlier this run; treated as no candidates, disclosed.`
    );
    return null;
  }
  if (budget?.exhausted()) {
    budget.noteExhausted(`before a ${hostClass} search`);
    return null;
  }
  return hostClass;
}

function tripOnSearchTimeout(
  budget: SourcingBudget | undefined,
  hostClass: string,
  err: unknown
): void {
  if (isDownloadTimeoutError(err)) {
    budget?.trip(
      hostClass,
      `search did not finish within ${Math.round(capTimeoutMs(budget, 10_000) / 1000)}s`
    );
  }
}

export async function searchPixabayVideos(
  query: string,
  opts?: StockSearchOptions
): Promise<StockCandidate[]> {
  const key = getPixabayKey();
  if (!key) {
    opts?.onNote?.(
      'Pixabay Video search skipped — PIXABAY_API_KEY is not set (or is a placeholder); treated as no candidates, disclosed.'
    );
    return [];
  }
  const cleanQ = cleanStockQuery(query, 'city night');
  if (!cleanQ) return [];
  const cacheKey = `video:${cleanQ.toLowerCase()}`;
  const cacheFile = pixabayCacheFile();
  const cache = loadPixabayCache(cacheFile);
  const cached = cache[cacheKey];
  if (cacheEntryFresh(cached)) {
    opts?.onNote?.(
      'Pixabay Video search served from the 24h cache — no search fetch this run; the cached search transport is not re-proven.'
    );
    return cached.items;
  }

  const url = new URL('https://pixabay.com/api/videos/');
  url.searchParams.set('key', key);
  url.searchParams.set('q', cleanQ);
  url.searchParams.set('per_page', '8');
  url.searchParams.set('safesearch', 'true');

  const hostClass = searchHostClassOrSkip(opts?.sourcingBudget, 'pixabay (cdn.pixabay.com)', opts?.onNote);
  if (!hostClass) return [];
  let resp: SearchApiFetchResult;
  try {
    resp = await fetchSearchApi(url.toString(), {
      label: 'Pixabay Video',
      headers: { 'User-Agent': 'creator-studio-local/1.0' },
      timeoutMs: capTimeoutMs(opts?.sourcingBudget, 10_000),
      fetchImpl: opts?.fetchImpl,
      pinnedResolver: opts?.pinnedResolver,
      pinnedConnector: opts?.pinnedConnector,
      onDisclosure: opts?.onNote,
    });
  } catch (err) {
    tripOnSearchTimeout(opts?.sourcingBudget, hostClass, err);
    throw err;
  }
  if (!resp.ok) {
    opts?.onNote?.(`Pixabay Video search failed (HTTP ${resp.status}); treated as no candidates, disclosed.`);
    return [];
  }
  const data = resp.json<{ hits?: unknown }>();
  const items: StockCandidate[] = [];
  const hits = Array.isArray(data?.hits) ? data.hits.slice(0, 50) : [];
  for (const rawHit of hits) {
    if (items.length >= MAX_STOCK_HITS) break;
    if (!rawHit || typeof rawHit !== 'object') continue;
    const hit = rawHit as Record<string, any>;
    const clipUrl = [hit.videos?.large?.url, hit.videos?.medium?.url,
      hit.videos?.small?.url, hit.videos?.tiny?.url]
      .find((u) => typeof u === 'string' && u) ?? '';
    if (!clipUrl || !remoteMediaUrlAllowed(clipUrl)
      || mediaUrlTextUnsafe(clipUrl)) continue;
    const tags = screenedTags(hit.tags);
    const cand = screenedCandidate({
      id: `pxv-${typeof hit.id === 'number' || typeof hit.id === 'string'
        ? hit.id : items.length}`,
      title: tags.length > 0
        ? `Pixabay Video — ${tags.slice(0, 3).join(', ')}`
        : 'Pixabay Video (untagged)',
      mediaUrl: clipUrl,
      sourcePageUrl: httpsPageUrl(hit.pageURL, 'https://pixabay.com/videos/'),
      creatorCredit: typeof hit.user === 'string'
        ? hit.user : 'Pixabay Contributor',
      provider: 'Pixabay Video',
      mediaType: 'video',
      // Batch 89: per-hit licence verbatim or unknown, never cleared.
      licence: hitLicence(hit),
      tags,
    });
    if (cand) items.push(cand);
  }
  cache[cacheKey] = { cachedAt: Date.now(), items };
  savePixabayCache(cache, cacheFile);
  return items;
}

export async function searchPixabayImages(
  query: string,
  opts?: StockSearchOptions
): Promise<StockCandidate[]> {
  const key = getPixabayKey();
  if (!key) {
    opts?.onNote?.(
      'Pixabay Photo search skipped — PIXABAY_API_KEY is not set (or is a placeholder); treated as no candidates, disclosed.'
    );
    return [];
  }
  const cleanQ = cleanStockQuery(query, 'city night');
  if (!cleanQ) return [];
  const cacheKey = `image:${cleanQ.toLowerCase()}`;
  const cacheFile = pixabayCacheFile();
  const cache = loadPixabayCache(cacheFile);
  const cached = cache[cacheKey];
  if (cacheEntryFresh(cached)) {
    opts?.onNote?.(
      'Pixabay Photo search served from the 24h cache — no search fetch this run; the cached search transport is not re-proven.'
    );
    return cached.items;
  }
  const url = new URL('https://pixabay.com/api/');
  url.searchParams.set('key', key);
  url.searchParams.set('q', cleanQ);
  url.searchParams.set('image_type', 'photo');
  url.searchParams.set('per_page', '8');
  url.searchParams.set('safesearch', 'true');
  const hostClass = searchHostClassOrSkip(opts?.sourcingBudget, 'pixabay (cdn.pixabay.com)', opts?.onNote);
  if (!hostClass) return [];
  let resp: SearchApiFetchResult;
  try {
    resp = await fetchSearchApi(url.toString(), {
      label: 'Pixabay Photo',
      headers: { 'User-Agent': 'creator-studio-local/1.0' },
      timeoutMs: capTimeoutMs(opts?.sourcingBudget, 10_000),
      fetchImpl: opts?.fetchImpl,
      pinnedResolver: opts?.pinnedResolver,
      pinnedConnector: opts?.pinnedConnector,
      onDisclosure: opts?.onNote,
    });
  } catch (err) {
    tripOnSearchTimeout(opts?.sourcingBudget, hostClass, err);
    throw err;
  }
  if (!resp.ok) {
    opts?.onNote?.(`Pixabay Photo search failed (HTTP ${resp.status}); treated as no candidates, disclosed.`);
    return [];
  }
  const data = resp.json<{ hits?: unknown }>();
  const items: StockCandidate[] = [];
  const hits = Array.isArray(data?.hits) ? data.hits.slice(0, 50) : [];
  for (const rawHit of hits) {
    if (items.length >= MAX_STOCK_HITS) break;
    if (!rawHit || typeof rawHit !== 'object') continue;
    const hit = rawHit as Record<string, any>;
    const imgUrl = [hit.largeImageURL, hit.webformatURL]
      .find((u) => typeof u === 'string' && u) ?? '';
    if (!imgUrl || !remoteMediaUrlAllowed(imgUrl)
      || mediaUrlTextUnsafe(imgUrl)) continue;
    const tags = screenedTags(hit.tags);
    const cand = screenedCandidate({
      id: `pxi-${typeof hit.id === 'number' || typeof hit.id === 'string'
        ? hit.id : items.length}`,
      title: tags.length > 0
        ? `Pixabay Photo — ${tags.slice(0, 3).join(', ')}`
        : 'Pixabay Photo (untagged)',
      mediaUrl: imgUrl,
      sourcePageUrl: httpsPageUrl(hit.pageURL, 'https://pixabay.com/'),
      creatorCredit: typeof hit.user === 'string'
        ? hit.user : 'Pixabay Contributor',
      provider: 'Pixabay Photo',
      mediaType: 'image',
      licence: hitLicence(hit),
      tags,
      thumbnailUrl: typeof hit.webformatURL === 'string'
        ? hit.webformatURL : undefined,
    });
    if (cand) items.push(cand);
  }
  cache[cacheKey] = { cachedAt: Date.now(), items };
  savePixabayCache(cache, cacheFile);
  return items;
}

export async function searchOpenverseImages(
  query: string,
  opts?: StockSearchOptions & { commercialOnly?: boolean }
): Promise<StockCandidate[]> {
  const cleanQ = cleanStockQuery(query, 'city street night');
  if (!cleanQ) return [];
  const url = new URL('https://api.openverse.org/v1/images/');
  url.searchParams.set('q', cleanQ);
  // 20 raw so screening (svg/url/screen) cannot zero a 12-hit page
  // before MAX_STOCK_HITS usable candidates are collected.
  url.searchParams.set('page_size', '20');
  if (opts?.commercialOnly) {
    url.searchParams.set('license_type', 'commercial');
  }
  const hostClass = searchHostClassOrSkip(opts?.sourcingBudget, 'openverse (api.openverse.org)', opts?.onNote);
  if (!hostClass) return [];
  let resp: SearchApiFetchResult;
  try {
    resp = await fetchSearchApi(url.toString(), {
      label: 'Openverse Image',
      headers: KEYLESS_SEARCH_HEADERS,
      timeoutMs: capTimeoutMs(opts?.sourcingBudget, 10_000),
      fetchImpl: opts?.fetchImpl,
      pinnedResolver: opts?.pinnedResolver,
      pinnedConnector: opts?.pinnedConnector,
      onDisclosure: opts?.onNote,
    });
  } catch (err) {
    tripOnSearchTimeout(opts?.sourcingBudget, hostClass, err);
    throw err;
  }
  if (!resp.ok) {
    opts?.onNote?.(`Openverse Image search failed (HTTP ${resp.status}); treated as no candidates, disclosed.`);
    return [];
  }
  const data = resp.json<{ results?: unknown }>();
  const items: StockCandidate[] = [];
  const results = Array.isArray(data?.results)
    ? data.results.slice(0, 50) : [];
  for (const rawItem of results) {
    if (items.length >= MAX_STOCK_HITS) break;
    if (!rawItem || typeof rawItem !== 'object') continue;
    const item = rawItem as Record<string, any>;
    if (typeof item.url !== 'string' || !remoteMediaUrlAllowed(item.url)
      || mediaUrlTextUnsafe(item.url)) continue;
    if (/\.svg(\?|$)/i.test(item.url)) continue;
    const cand = screenedCandidate({
      id: `ovi-${typeof item.id === 'number' || typeof item.id === 'string'
        ? item.id : items.length}`,
      title: typeof item.title === 'string'
        ? item.title : 'Openverse Image (untitled)',
      mediaUrl: item.url,
      sourcePageUrl: httpsPageUrl(item.foreign_landing_url, item.url),
      creatorCredit: typeof item.creator === 'string'
        ? item.creator : 'Unknown creator',
      provider: 'Openverse Image',
      mediaType: 'image',
      licence: normalizeLicenceLabel(
        typeof item.license === 'string' ? item.license : null,
        typeof item.license_version === 'string'
          ? item.license_version : null),
      tags: screenedTags(item.tags),
      thumbnailUrl: typeof item.thumbnail === 'string'
        ? item.thumbnail : undefined,
    });
    if (cand) items.push(cand);
  }
  if (items.length === 0 && results.length > 0) {
    // 21 Dec: a raw>0 / usable=0 page read as an empty pool.
    opts?.onNote?.(
      `Openverse Image returned ${results.length} raw result(s) for "${cleanQ}" but 0 usable candidates (screened out: url/svg/screen); treated as no candidates, disclosed.`);
  }
  return items;
}

/**
 * Wikimedia Commons images (keyless, 15 Dec 2026 sourcing fix):
 * second keyless stock rung beside Openverse so one provider's
 * outage cannot zero the stock pool. Licence is the per-file
 * LicenseShortName verbatim (screened) or 'licence unknown' —
 * never cleared. Agency licence partition still applies.
 */
export async function searchWikimediaImages(
  query: string,
  opts?: StockSearchOptions
): Promise<StockCandidate[]> {
  const cleanQ = cleanStockQuery(query, 'city street night');
  if (!cleanQ) return [];
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('format', 'json');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrsearch', `filetype:bitmap ${cleanQ}`);
  url.searchParams.set('gsrnamespace', '6');
  // 20 raw so mime/url screening cannot zero the page (21 Dec).
  url.searchParams.set('gsrlimit', '20');
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|extmetadata|mime');
  url.searchParams.set('iiurlwidth', '1080');
  const hostClass = searchHostClassOrSkip(opts?.sourcingBudget, 'wikimedia (commons.wikimedia.org)', opts?.onNote);
  if (!hostClass) return [];
  let resp: SearchApiFetchResult;
  try {
    resp = await fetchSearchApi(url.toString(), {
      label: 'Wikimedia Image',
      headers: KEYLESS_SEARCH_HEADERS,
      timeoutMs: capTimeoutMs(opts?.sourcingBudget, 10_000),
      fetchImpl: opts?.fetchImpl,
      pinnedResolver: opts?.pinnedResolver,
      pinnedConnector: opts?.pinnedConnector,
      onDisclosure: opts?.onNote,
    });
  } catch (err) {
    tripOnSearchTimeout(opts?.sourcingBudget, hostClass, err);
    throw err;
  }
  if (!resp.ok) {
    opts?.onNote?.(`Wikimedia Image search failed (HTTP ${resp.status}); treated as no candidates, disclosed.`);
    return [];
  }
  const data = resp.json<{
    query?: { pages?: unknown };
    error?: { code?: unknown; info?: unknown };
  }>();
  // 21 Dec smoke root cause: MediaWiki returns API errors (maxlag,
  // search parse) as HTTP 200 + {error:{...}}; ignoring the field
  // read as a silent empty pool. Name it, screened, disclosed.
  if (data?.error && typeof data.error === 'object') {
    const code = screenedOwnerText(
      typeof data.error.code === 'string' ? data.error.code : '', 60, 'unknown');
    const info = screenedOwnerText(
      typeof data.error.info === 'string' ? data.error.info : '', 160, '');
    opts?.onNote?.(
      `Wikimedia Image search failed (API error ${code}${info ? `: ${info}` : ''}); treated as no candidates, disclosed.`);
    return [];
  }
  const pages = data?.query?.pages && typeof data.query.pages === 'object'
    ? Object.values(data.query.pages as Record<string, unknown>).slice(0, 50)
    : [];
  const items: StockCandidate[] = [];
  let screenedOut = 0;
  for (const rawPage of pages) {
    if (items.length >= MAX_STOCK_HITS) break;
    if (!rawPage || typeof rawPage !== 'object') { screenedOut += 1; continue; }
    const page = rawPage as Record<string, any>;
    const info = Array.isArray(page.imageinfo) ? page.imageinfo[0] : null;
    if (!info || typeof info !== 'object') { screenedOut += 1; continue; }
    const mime = typeof info.mime === 'string' ? info.mime : '';
    if (!/^image\/(jpeg|png|webp)$/.test(mime)) { screenedOut += 1; continue; }
    let mediaUrl = typeof info.thumburl === 'string' && info.thumburl
      ? info.thumburl
      : typeof info.url === 'string' ? info.url : '';
    try {
      const parsed = new URL(mediaUrl);
      for (const name of [...parsed.searchParams.keys()]) {
        if (/^utm_/i.test(name)) parsed.searchParams.delete(name);
      }
      mediaUrl = parsed.toString();
    } catch { screenedOut += 1; continue; }
    if (!remoteMediaUrlAllowed(mediaUrl) || mediaUrlTextUnsafe(mediaUrl)) {
      screenedOut += 1; continue;
    }
    const title = typeof page.title === 'string'
      ? page.title.replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ')
      : 'Wikimedia Image (untitled)';
    const ext = info.extmetadata && typeof info.extmetadata === 'object'
      ? info.extmetadata as Record<string, any> : {};
    const licenceRaw = typeof ext.LicenseShortName?.value === 'string'
      ? ext.LicenseShortName.value : '';
    const artistRaw = typeof ext.Artist?.value === 'string'
      ? ext.Artist.value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
      : '';
    const cand = screenedCandidate({
      id: `wmi-${typeof page.pageid === 'number' || typeof page.pageid === 'string'
        ? page.pageid : items.length}`,
      title,
      mediaUrl,
      sourcePageUrl: httpsPageUrl(
        typeof info.descriptionurl === 'string' ? info.descriptionurl : '',
        'https://commons.wikimedia.org/'),
      creatorCredit: artistRaw || 'Wikimedia Commons contributor',
      provider: 'Wikimedia Image',
      mediaType: 'image',
      licence: screenedOwnerText(licenceRaw, 200, 'licence unknown'),
      tags: screenedTags(title.split(/[^A-Za-z0-9]+/).filter((w: string) => w.length > 2)),
      thumbnailUrl: mediaUrl,
    });
    if (cand) items.push(cand); else screenedOut += 1;
  }
  if (items.length === 0 && pages.length > 0) {
    opts?.onNote?.(
      `Wikimedia Image returned ${pages.length} raw page(s) for "${cleanQ}" but 0 usable candidates (screened out: ${screenedOut} mime/url/screen); treated as no candidates, disclosed.`);
  }
  return items;
}

function getPexelsKey(): string | null {
  const raw = process.env.PEXELS_API_KEY?.trim();
  return ownerKeyUsable(raw) ? raw : null;
}

export function stockProviderStatus(): {
  pixabay: 'configured' | 'needs_key';
  openverse: 'keyless';
  wikimedia: 'keyless';
  pexels: 'configured' | 'needs_key';
} {
  return {
    pixabay: getPixabayKey() ? 'configured' : 'needs_key',
    openverse: 'keyless',
    wikimedia: 'keyless',
    pexels: getPexelsKey() ? 'configured' : 'needs_key',
  };
}

export async function searchPexelsVideos(
  query: string,
  opts?: StockSearchOptions
): Promise<StockCandidate[]> {
  const key = getPexelsKey();
  if (!key) {
    opts?.onNote?.(
      'Pexels Video search skipped — PEXELS_API_KEY is not set (or is a placeholder); treated as no candidates, disclosed.'
    );
    return [];
  }
  const cleanQ = cleanStockQuery(query, 'city night');
  if (!cleanQ) return [];
  const url = new URL('https://api.pexels.com/videos/search');
  url.searchParams.set('query', cleanQ);
  url.searchParams.set('per_page', '8');
  const hostClass = searchHostClassOrSkip(opts?.sourcingBudget, 'pexels (videos.pexels.com)', opts?.onNote);
  if (!hostClass) return [];
  let resp: SearchApiFetchResult;
  try {
    resp = await fetchSearchApi(url.toString(), {
      label: 'Pexels Video',
      headers: { Authorization: key, 'User-Agent': 'creator-studio-local/1.0' },
      timeoutMs: capTimeoutMs(opts?.sourcingBudget, 10_000),
      fetchImpl: opts?.fetchImpl,
      pinnedResolver: opts?.pinnedResolver,
      pinnedConnector: opts?.pinnedConnector,
      onDisclosure: opts?.onNote,
    });
  } catch (err) {
    tripOnSearchTimeout(opts?.sourcingBudget, hostClass, err);
    throw err;
  }
  if (!resp.ok) {
    opts?.onNote?.(`Pexels Video search failed (HTTP ${resp.status}); treated as no candidates, disclosed.`);
    return [];
  }
  const data = resp.json<{ videos?: unknown }>();
  const items: StockCandidate[] = [];
  const videos = Array.isArray(data?.videos) ? data.videos.slice(0, 50) : [];
  for (const rawVideo of videos) {
    if (items.length >= MAX_STOCK_HITS) break;
    if (!rawVideo || typeof rawVideo !== 'object') continue;
    const video = rawVideo as Record<string, any>;
    const files = (Array.isArray(video.video_files)
      ? video.video_files.slice(0, 20) : [])
      .filter((f: any) => f && typeof f.link === 'string'
        && remoteMediaUrlAllowed(f.link) && !mediaUrlTextUnsafe(f.link));
    if (files.length === 0) continue;
    const chosen = files.find((f: any) => typeof f.width === 'number'
      && Number.isFinite(f.width) && f.width >= 720 && f.width <= 1920)
      ?? files[0];
    const cand = screenedCandidate({
      id: `pxl-${typeof video.id === 'number' || typeof video.id === 'string'
        ? video.id : items.length}`,
      title: 'Pexels Video (no title metadata)',
      mediaUrl: chosen.link,
      sourcePageUrl: httpsPageUrl(
        video.url, 'https://www.pexels.com/videos/'),
      creatorCredit: typeof video.user?.name === 'string'
        ? video.user.name : 'Pexels Contributor',
      provider: 'Pexels Video',
      mediaType: 'video',
      licence: hitLicence(video),
      tags: [],
      thumbnailUrl: typeof video.image === 'string'
        ? video.image : undefined,
    });
    if (cand) items.push(cand);
  }
  return items;
}

function inferMediaExtAndMime(
  contentType: string,
  rawUrl: string,
  expectedType: 'video' | 'image'
): { ext: string; mimeType: string } {
  const ct = contentType.toLowerCase();
  const cleanPath = rawUrl.split('?')[0].toLowerCase();
  if (expectedType === 'video' || ct.includes('video/')) {
    if (ct.includes('webm') || cleanPath.endsWith('.webm')) {
      return { ext: '.webm', mimeType: 'video/webm' };
    }
    return { ext: '.mp4', mimeType: 'video/mp4' };
  }
  if (ct.includes('png') || cleanPath.endsWith('.png')) {
    return { ext: '.png', mimeType: 'image/png' };
  }
  if (ct.includes('webp') || cleanPath.endsWith('.webp')) {
    return { ext: '.webp', mimeType: 'image/webp' };
  }
  return { ext: '.jpg', mimeType: 'image/jpeg' };
}

export async function downloadAndCacheStockAsset(params: {
  creatorId: string;
  candidate: StockCandidate;
  sceneNumber: number;
  /** Provenance origin recorded on the asset. Meme cards pass
   * 'third_party_reference' so they are never labelled licensed stock. */
  origin?: AssetProvenance['origin'];
  /** Batch 12A: overall sourcing deadline + circuit breaker. */
  sourcingBudget?: SourcingBudget;
  /**
   * Injectable fetch (tests). When supplied the download is NOT
   * DNS-pinned (disclosed via onDisclosure); when absent the batch-31
   * pinned transport is used (resolve + validate every answer,
   * connect pinned IP, Host/SNI hostname, redirect re-plan).
   */
  fetchImpl?: typeof fetch;
  /** Batch 31 probe mode: unmeasured blocks agency / warns personal. Default agency. */
  mode?: ProbeGateMode;
  /** Injectable DNS resolver / pinned connector / ffprobe runner (tests, zero quota). */
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
  probeRunner?: FfprobeRunner;
  /** Disclosure sink for transport/probe honesty notes. */
  onDisclosure?: (note: string) => void;
}): Promise<AssetProvenance> {
  const { creatorId, sceneNumber } = params;
  const budget = params.sourcingBudget;
  if (!isSafeCreatorId(creatorId)
    || !Number.isInteger(sceneNumber)
    || sceneNumber < 0 || sceneNumber > 63) {
    throw new Error('Blocked unsafe creator id or scene number.');
  }
  // Batch 89: the recorded candidate is the screened shape —
  // licence verbatim/unknown, https page URL, bounded tags/text.
  const candidate = screenedCandidate(params.candidate);
  if (!candidate) {
    throw new Error(`Blocked unsafe media URL for scene ${sceneNumber}.`);
  }
  const hostClass = hostClassForUrl(candidate.mediaUrl, candidate.provider);
  if (budget?.isTripped(hostClass)) {
    throw new Error(
      `${candidate.provider} download skipped — ${hostClass} timed out earlier this run (circuit breaker).`
    );
  }
  if (budget?.exhausted()) {
    budget.noteExhausted(`before a ${candidate.provider} download for scene ${sceneNumber}`);
    throw new Error(
      `${candidate.provider} download skipped — sourcing deadline budget exhausted.`
    );
  }

  // Batch 31: pinned transport by default. An injected fetchImpl
  // (tests) bypasses pinning and is disclosed as unpinned — it must
  // never be quoted as DNS-pinned evidence.
  let status: number;
  let finalUrl = candidate.mediaUrl;
  let contentType = '';
  let buf: Buffer;
  // Batch 32 diff-review: the DNS-pinned disclosure is emitted only
  // once the asset is accepted (probe gate passed), never for a
  // download that is then rejected on status/sniff/probe.
  let pinnedDisclosure: string | null = null;
  if (params.fetchImpl) {
    params.onDisclosure?.(
      `${candidate.provider} download used an injected fetch (unpinned transport) — DNS pinning not proven for this asset.`,
    );
    let resp: Response;
    try {
      resp = await params.fetchImpl(candidate.mediaUrl, {
        headers: { 'User-Agent': 'creator-studio-local/1.0' },
        redirect: 'follow',
        signal: AbortSignal.timeout(capTimeoutMs(budget, 18_000)),
      });
    } catch (err) {
      if (isDownloadTimeoutError(err)) {
        budget?.trip(hostClass,
          `${candidate.provider} download did not finish within ${Math.round(capTimeoutMs(budget, 18_000) / 1000)}s`);
        throw new Error(
          `${candidate.provider} download timed out (hang, not an ordinary failure); circuit breaker tripped for ${hostClass} this run.`);
      }
      throw err;
    }
    status = resp.status;
    finalUrl = resp.url || candidate.mediaUrl;
    // Batch 32 diff-review: restore the pre-batch31 precedence —
    // HTTP status is judged before the redirect target, content
    // type/length and, critically, before reading the body. The
    // restored splice read error bodies unbounded (arrayBuffer with
    // only a possibly-absent content-length header as a cap).
    if (status < 200 || status >= 300) {
      throw new Error(`${candidate.provider} download returned HTTP ${status}.`);
    }
    if (resp.url && !remoteMediaUrlAllowed(resp.url)) {
      throw new Error('Blocked unsafe redirect target while caching stock asset.');
    }
    contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const contentLen = Number(resp.headers.get('content-length') || '0');
    if (contentLen > MAX_MEDIA_DOWNLOAD_BYTES) {
      throw new Error(`Stock asset exceeds ${Math.round(MAX_MEDIA_DOWNLOAD_BYTES / (1024 * 1024))} MB limit.`);
    }
    try {
      buf = Buffer.from(await resp.arrayBuffer());
    } catch (err) {
      if (isDownloadTimeoutError(err)) {
        budget?.trip(hostClass,
          `${candidate.provider} download body stalled past ${Math.round(capTimeoutMs(budget, 18_000) / 1000)}s`);
        throw new Error(
          `${candidate.provider} download timed out while reading the body (hang); circuit breaker tripped for ${hostClass} this run.`);
      }
      throw err;
    }
  } else {
    // Batch 82: credential-shaped query/fragment params are
    // stripped BEFORE the direct pinned fetch (this path bypassed
    // searchApiFetch's wrapper, so auth=/sig=/x-api-key-shaped
    // params rode the initial request and any same-host redirect;
    // dnsPin now also strips shape-wide cross-host, latched).
    let pinnedUrl = candidate.mediaUrl;
    let strippedCredentialParams = 0;
    try {
      const parsedMedia = new URL(candidate.mediaUrl);
      strippedCredentialParams = stripSensitiveQueryParams(parsedMedia);
      if (parsedMedia.hash) { parsedMedia.hash = ''; }
      pinnedUrl = parsedMedia.toString();
    } catch { /* remoteMediaUrlAllowed already gated the URL text */ }
    const pinned = await fetchPinnedHttps({
      url: pinnedUrl,
      resolver: params.pinnedResolver,
      connector: params.pinnedConnector,
      maxBytes: MAX_MEDIA_DOWNLOAD_BYTES,
      timeoutMs: capTimeoutMs(budget, 18_000),
    });
    if (!pinned.fetchReady || !pinned.body) {
      // 15 Dec 2026: narrow disclosed operator-proxy fallback on
      // fake-IP DNS blocks only (proxyEgress.ts); fetchReady false.
      const proxyEligible = !params.pinnedResolver && !params.pinnedConnector
        && fakeIpPinBlock(pinned.blocks) && operatorProxyConfigured();
      if (!proxyEligible) {
        const detail = pinned.blocks.join('; ') || 'pinned transport refused';
        if (/timed out/i.test(detail)) {
          budget?.trip(hostClass,
            `${candidate.provider} pinned download timed out; circuit breaker tripped for ${hostClass} this run.`);
        }
        throw new Error(`${candidate.provider} pinned download blocked for scene ${sceneNumber}: ${detail}`);
      }
      const proxied = await fetchViaOperatorProxy({
        url: pinnedUrl,
        label: `${candidate.provider} download`,
        headers: { 'User-Agent': 'creator-studio-local/1.0' },
        timeoutMs: capTimeoutMs(budget, 18_000),
        maxBytes: MAX_MEDIA_DOWNLOAD_BYTES,
      });
      status = proxied.status;
      finalUrl = candidate.mediaUrl;
      contentType = (proxied.headers['content-type'] || '').toLowerCase();
      buf = proxied.body;
      pinnedDisclosure = proxied.disclosure
        + (strippedCredentialParams > 0
          ? `; ${strippedCredentialParams} credential-shaped query parameter(s) stripped before fetch`
          : '')
        + `; licence "${candidate.licence || 'licence unknown'}" surfaced, not cleared.`;
    } else {
    status = pinned.status ?? 0;
    finalUrl = pinned.finalUrl;
    // Batch 32 diff-review: re-audit the pinned final URL with the
    // same strict remote-media gate the injected branch applies to
    // redirect targets (dnsPin re-plans hops, but this module's
    // licence/URL honesty gate must not depend on that alone).
    if (!remoteMediaUrlAllowed(finalUrl)) {
      throw new Error('Blocked unsafe redirect target while caching stock asset.');
    }
    contentType = (pinned.headers['content-type'] || '').toLowerCase();
    buf = Buffer.from(pinned.body);
    // Batch 34: final HOST only — a signed media URL's query string
    // must never land in a run note.
    pinnedDisclosure =
      `${candidate.provider} download DNS-pinned (${pinned.hops.length} hop(s), final host ${(() => { try { return new URL(pinned.finalUrl).hostname; } catch { return 'unknown host'; } })()})` +
      (strippedCredentialParams > 0
        ? `; ${strippedCredentialParams} credential-shaped query parameter(s) stripped before fetch`
        : '') +
      `; licence "${candidate.licence || 'licence unknown'}" surfaced, not cleared.`;
    }
  }
  if (status < 200 || status >= 300) {
    throw new Error(`${candidate.provider} download returned HTTP ${status}.`);
  }
  if (contentType.includes('text/html') || contentType.includes('application/json') || contentType.includes('image/svg')) {
    throw new Error(`Unexpected Content-Type (${contentType}) instead of media binary.`);
  }
  if (buf.byteLength < 512) {
    throw new Error('Downloaded media file was empty or truncated.');
  }
  if (buf.byteLength > MAX_MEDIA_DOWNLOAD_BYTES) {
    throw new Error(`Stock asset exceeds ${Math.round(MAX_MEDIA_DOWNLOAD_BYTES / (1024 * 1024))} MB limit.`);
  }

  const { ext, mimeType } = inferMediaExtAndMime(
    contentType,
    finalUrl || candidate.mediaUrl,
    candidate.mediaType
  );
  const assetId = `mat-stock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const safeFilename = `${assetId}${ext}`;
  const mediaDir = path.join(DATA_ROOT, creatorId, 'media');
  fs.mkdirSync(mediaDir, { recursive: true });
  // Batch 89: a symlinked creator/media dir escaping DATA_ROOT
  // never receives the download.
  if (!fs.realpathSync(mediaDir)
    .startsWith(fs.realpathSync(DATA_ROOT) + path.sep)) {
    throw new Error('Blocked unsafe media directory.');
  }
  const targetPath = path.join(mediaDir, safeFilename);
  fs.writeFileSync(targetPath, buf);

  // Verify on disk BEFORE recording: exists, non-zero size, decodable. A file
  // that fails verification is deleted and never recorded as the scene's visual.
  const verification = verifyAssetOnDisk(
    targetPath, candidate.mediaType, { confineRoot: DATA_ROOT });
  if (!verification.ok) {
    try {
      fs.unlinkSync(targetPath);
    } catch {
      // Already gone or not removable; the record is what matters — it is not made.
    }
    throw new Error(
      `Downloaded ${candidate.provider} asset failed on-disk verification for scene ${sceneNumber} (${verification.reason}).`
    );
  }

  // Batch 31: ffprobe the downloaded bytes before use (sniff alone
  // proves a signature, not decode shape). Blocked deletes + throws;
  // unmeasured blocks agency / warns personal. The ProbeSummary
  // sidecar (<assetId>.probe.json beside the media file) joins the
  // licence record for approval/render recompute — licence itself is
  // surfaced on the asset, never cleared by probing.
  // Injected-transport exception, disclosed: when fetchImpl is a test
  // double and no probeRunner is injected, the external boundary is
  // faked end-to-end (fake media bytes cannot probe), so no probe is
  // run, NO sidecar is written, and approval recompute reads the
  // asset unmeasured. Production (pinned transport) always probes.
  const assetRecord: AssetProvenance = {
    id: assetId,
    title: candidate.title,
    kind: candidate.mediaType === 'image' ? 'image_frame' : 'stock_fallback',
    origin: params.origin ?? 'licensed_stock',
    source: `${candidate.provider} (${candidate.sourcePageUrl})`,
    creatorCredit: candidate.creatorCredit || 'Unknown creator',
    licence: candidate.licence || 'licence unknown',
    commercialAllowed: commercialAllowedForLicence(candidate.licence),
    addedAt: new Date().toISOString(),
    mediaUrl: `/api/creators/${creatorId}/media/${safeFilename}`,
    mimeType,
    mediaKind: candidate.mediaType,
    sourcePageUrl: candidate.sourcePageUrl,
    tags: [candidate.provider.toLowerCase().replace(/\s+/g, '_'), ...candidate.tags],
    verifiedAt: verification.checkedAt,
    verifiedBytes: verification.bytes,
    verification,
  };
  if (params.fetchImpl && !params.probeRunner) {
    params.onDisclosure?.(
      `${candidate.provider} asset NOT probe-verified: injected transport (tests) — ffprobe gate not run, no probe sidecar written.`,
    );
    return assetRecord;
  }
  const probeGate = await probeStagedUpload({
    dir: mediaDir,
    uploadId: assetId,
    stagedPath: targetPath,
    filename: safeFilename,
    declaredKind: candidate.mediaType,
    sizeBytes: buf.byteLength,
    wholeFileSha256: createHash('sha256').update(buf).digest('hex'),
    // Exact personal only; corrupt/omitted mode probes agency-strict.
    mode: params.mode === 'personal' ? 'personal' : 'agency',
    runner: params.probeRunner,
  });
  if (!probeGate.allowed) {
    try { fs.unlinkSync(targetPath); } catch { /* record is what matters */ }
    removeProbeSidecar(mediaDir, assetId);
    throw new Error(
      `Downloaded ${candidate.provider} asset failed ffprobe gate for scene ${sceneNumber} (409): ${probeGate.blocks.join('; ')}`,
    );
  }
  if (pinnedDisclosure) params.onDisclosure?.(pinnedDisclosure);
  params.onDisclosure?.(probeGate.disclosure);
  for (const w of probeGate.warnings) params.onDisclosure?.(w);

  return assetRecord;
}


/**
 * Ensures EVERY scene in a generated ReelRun has a real, locally cached visual asset
 * (verified on disk) fetched from Pixabay (video/photo), Openverse (image),
 * or kept
 * from verified creator-uploaded media. Fails loudly if ANY scene lacks a valid visual.
 */
export async function sourceRealVisualsForScenes(params: {
  workspace: CreatorWorkspace;
  scenes: ReelScene[];
  reelTitle: string;
  /** The run's Reel Recipe. Its visual.textCardAllowed decides the last fallback rung. */
  recipe?: ReelRecipe | null;
  /**
   * YouTube per-scene downloading rung: after licensed stock fails and
   * before the text-card last rung, search YouTube and download a clip
   * (licence unknown, human approval is the control). Blocker B:
   * OFF by default in agency AND personal mode (reference-link
   * only) — only an exact `true` here is the creator's explicit
   * opt-in for this run; absent/false/non-boolean never downloads,
   * and a corrupt mode fails closed even with `true`.
   */
  videoSourcing?: boolean;
  /**
   * Premise-clip downloading opt-in, separate from the generic
   * rung so ticking premise never silently enables per-scene
   * YouTube downloads (and vice versa). Same blocker-B rules as
   * videoSourcing. When omitted, premise falls back to the
   * videoSourcing opt-in for legacy callers that passed one flag
   * for the whole lane.
   */
  premiseClipOptIn?: boolean;
  /** Injectable YouTube rung for tests; defaults to the real implementation. */
  youtubeRung?: (args: {
    workspace: CreatorWorkspace;
    sceneNumber: number;
    query: string;
    durationSec: number;
    /** Batch 12A per-scene child budget (<=60s of the total). */
    sourcingBudget: SourcingBudget;
    /**
     * Batch 15A: scene 1 only — hook text the generic candidate is
     * vision-scored against before acceptance (one call max,
     * premise floors; rejected/unscored returns asset null so
     * scene 1 hook-cards). Absent on other scenes.
     */
    hookScoreText?: string;
    concreteNouns?: string[];
  }) => Promise<{
    asset: AssetProvenance | null;
    note: string;
    hookVisualScore?: import('./videoSourcing').Scene1GenericHookScore;
  }>;
  /**
   * Batch 15A: hook text for scene-1 generic-YouTube scoring.
   * The pipeline should pass the real hook; absent, scene 1's
   * caption + visual description stand in (disclosed in the rung
   * note as scored against scene-1 text, not a claimed hook).
   */
  hookText?: string;
  /**
   * Licence handling at sourcing time. 'agency' (default) filters NC,
   * ND, unknown and unrecognised licences at ranking time so scenes
   * fill with commercially usable stock or fall through to the next
   * rung — the live-test defect was CC-BY-NC assets reaching agency
   * export. 'personal' keeps every candidate (personal mode warns +
   * attests at approval/export instead). Default is agency because
   * generation carries no mode today and parseMode defaults to agency;
   * the pipeline should pass the resolved mode when it has one.
   */
  mode?: LicenceUseMode;
  /**
   * Stock vision (batch 5C): batched Gemini thumbnail scoring of
   * tag-passing candidates + focal point for the render crop.
   * Default on; unavailable/quota applies the unverified relevance
   * floor to tag evidence (batch 11B), disclosed. Injectable scorer.
   */
  stockVision?: boolean;
  visionScorer?: (args: {
    candidates: StockCandidate[];
    need: SceneVisualNeed;
    /**
     * Batch 18: the scorer MUST call this immediately before its
     * provider call (the default scorer does, after cache/key/
     * thumbnail checks) and make NO call when denied. A scorer that
     * reports callsUsed > 0 without reserving is disclosed as an
     * unbudgeted call in the run record, never silently accepted.
     */
    reserveAttempt: (attempt: number) => { allowed: boolean; disclosure: string };
  }) => Promise<VisionScoringResult>;
  /**
   * Batch 11B/18: injectable vision-lane quota reservation (tests /
   * coordinator wiring). Default: the shared budget's vision lane.
   * Consulted only at the point a provider call will actually be
   * made — previously the spend ran before the scorer, so cached /
   * no-key / no-thumbnail scenes burned the 3/day vision lane for a
   * call that never happened. Denied = no call, unverified floor
   * decides (below), lane + reason disclosed.
   */
  visionQuotaSpend?: () => { allowed: boolean; disclosure: string };
  /** Batch 7 visual lane. auto prefers creator human/screen material. */
  visualPolicy?: { lane?: 'auto'|'human'|'screen'|'stock_ok'; stockCapShare?: number };
  /** Batch 7 premise hook: sourced for scene 1 before stock when no creator visual covers it. */
  premiseHook?: { query: string; hookText: string };
  premiseRung?: (args: { workspace: CreatorWorkspace; query: string; hookText: string; durationSec: number; sourcingBudget: SourcingBudget }) => Promise<{ asset: AssetProvenance | null; note: string; premiseMatch?: string; matchedTerms?: string[] }>;
  /**
   * Batch 10B: buyer-supplied detail text. When it carries real
   * figures and no creator/premise material covers a suitable
   * scene, one scene becomes a proof card (receipt of the buyer's
   * own figures, verbatim) instead of stock/text-card. Figures are
   * never invented; no figures = existing ladder, disclosed.
   */
  buyerDetail?: string;
  /**
   * Batch 12A overall sourcing deadline + circuit breaker, shared
   * by premise (child <=90s), stock searches/downloads and the
   * per-scene YouTube rung (child <=60s/scene). Default: a fresh
   * 240s total budget. The pipeline passes its own so the budget
   * clock starts at the sourcing call site; either way sourcing
   * ends well before the 600s job watchdog and the critique floor.
   */
  sourcingBudget?: SourcingBudget;
  /** Injectable fetch for stock search/download + YouTube rungs (tests). */
  fetchImpl?: typeof fetch;
  /**
   * Injectable keyless-ladder pacing (tests). Absent, pacing
   * resolves by transport (resolveKeylessPacing): real transport
   * keeps the 350ms rung spacing, an injected/swapped mock
   * transport runs the same ladder instantly instead of sleeping
   * seconds against an instant mock (21 Dec test-timeout fix).
   */
  keylessSleepFn?: (ms: number) => Promise<void>;
  keylessQuerySpacingMs?: number;
  /**
   * Batch 31: injectable ffprobe runner for the stock download probe
   * gate (tests with fake media bytes must inject this, exactly as
   * they inject fetchImpl — the gate itself never fakes a verdict).
   */
  probeRunner?: FfprobeRunner;
  /** Batch 31: injectable DNS resolver / pinned connector for stock downloads (tests). */
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
}): Promise<{
  scenes: ReelScene[];
  fetchedAssets: AssetProvenance[];
  providersUsed: string[];
  /** One verified record per scene that has a file; the single source of truth for the warning. */
  sceneVisualRecords: SceneVisualRecord[];
  /** Scene numbers that fell back to a text card (no footage). */
  textCardScenes: number[];
  /** Batch 10B: scene numbers assigned a buyer-figure proof card. */
  proofCardScenes: number[];
  /** Labelled visual fallbacks for generationRepairs disclosure (v4). */
  visualFallbackNotes: string[];
}> {
  const { workspace, scenes, reelTitle, recipe } = params;
  const budget = params.sourcingBudget ?? createSourcingBudget();
  // Blocker B: exact mode only. A corrupt/typo mode ('Personal',
  // 'agency ', non-string) reads agency-strict for licence
  // filtering and fails the YouTube downloading lane closed —
  // it must never fall into the personal-lenient branch by
  // failing an `=== 'agency'` comparison.
  const genericYouTubeLane = resolveYouTubeDownloadLane({
    mode: params.mode, explicit: params.videoSourcing,
  });
  const premiseYouTubeLane = resolveYouTubeDownloadLane({
    mode: params.mode,
    explicit: params.premiseClipOptIn ?? params.videoSourcing,
  });
  const mode: LicenceUseMode = genericYouTubeLane.mode;
  const genericYouTubeEnabled = genericYouTubeLane.enabled;
  const premiseYouTubeEnabled = premiseYouTubeLane.enabled;
  const textCardAllowed = recipe ? recipe.visual.textCardAllowed : true;
  const fetchedAssets: AssetProvenance[] = [];
  const providersUsed = new Set<string>();
  const usedUrls = new Set<string>();
  const usedLocalMediaUrls = new Set<string>();
  const sceneVisualRecords: SceneVisualRecord[] = [];
  const textCardScenes: number[] = [];
  const proofCardScenes: number[] = [];

  const resolvedScenes: ReelScene[] = [];
  const visualFallbackNotes: string[] = [];
  // Batch 14E: dedupe provider search skip/failure notes per run.
  const providerSearchNotesSeen = new Set<string>();

  // ── Batch 7 human-presence / premise lane, batch 9 planner ──
  // Deterministic, before stock. planCreatorLaneAssignments owns the
  // tier rules: on_camera/screen_proof material demotes BOTH stock
  // and script text cards on every scene; b_roll/still only fill when
  // no human/screen material exists; an unfillable lane returns a
  // needs-buyer-input placeholder note instead of falling through to
  // stock silently. Files are verified on disk here before planning,
  // so a registered-but-missing clip never claims a scene.
  type LaneAssignment = { asset: AssetProvenance; rung: 'creator'|'premise_youtube'|'instagram'; sourceStartSec: number; note: string };
  const laneAssignments = new Map<number, LaneAssignment>();
  const lane = params.visualPolicy?.lane ?? 'auto';
  let creatorPlaceholderScenes: import('../src/lib/creatorShotList').CreatorPlaceholderScene[] = [];
  if (lane !== 'stock_ok') {
    const creatorVisuals = workspace.materials
      .filter((m) => m.origin === 'creator_original' && m.mediaUrl && (m.mediaKind === 'video' || m.mediaKind === 'image' || /\.(mp4|mov|webm|png|jpe?g|webp)$/i.test(m.mediaUrl)))
      .filter((m) => verifyAssetRecord(workspace.id, m.mediaUrl, m.mediaKind === 'image' ? 'image' : 'video').ok);
    const plan = planCreatorLaneAssignments({ materials: creatorVisuals, scenes, lane, buyerDetail: params.buyerDetail });
    for (const a of plan.assignments) {
      laneAssignments.set(a.sceneIndex, { asset: a.asset, rung: 'creator', sourceStartSec: a.sourceStartSec, note: a.note });
    }
    if (plan.assignments.length) {
      visualFallbackNotes.push(`Visual lane: ${plan.assignments.length}/${scenes.length} scene(s) assigned creator material before stock (${plan.pool.map((m)=>`${m.title} [${creatorMaterialRole(m)}]`).join(', ')}); stock and text cards demoted where creator material covers the scene.`);
    }
    creatorPlaceholderScenes = plan.placeholderScenes;
    if (plan.placeholderNote) visualFallbackNotes.push(plan.placeholderNote);
  }
  // Batch 14E: record whether the premise rung actually fired so the
  // rung summary below can disclose a non-attempt (no plan supplied /
  // video sourcing off / creator covers scene 1) instead of silence.
  const premiseRungFired = Boolean(
    params.premiseHook && !laneAssignments.has(0) && premiseYouTubeEnabled
  );
  if (premiseRungFired) {
    const rung = params.premiseRung ?? (async (args) => {
      const { sourcePremiseClipForHook } = await import('./videoSourcing');
      return sourcePremiseClipForHook({
        workspace: args.workspace,
        query: args.query,
        hookText: args.hookText,
        durationSec: args.durationSec,
        deps: { sourcingBudget: args.sourcingBudget, fetchImpl: params.fetchImpl, pinnedResolver: params.pinnedResolver, pinnedConnector: params.pinnedConnector },
      });
    });
    // Batch 12A: premise gets at most 90s of the shared 240s total;
    // a hung premise download falls to stock/hook-card disclosed
    // instead of eating the job (14 Dec live defect).
    const premise = await rung({
      workspace,
      query: params.premiseHook!.query,
      hookText: params.premiseHook!.hookText,
      durationSec: scenes[0]?.durationSec || 2.5,
      sourcingBudget: budget.child(SOURCING_PREMISE_BUDGET_MS, 'premise sourcing'),
    })
      .catch((err)=>({ asset: null, note: `Scene 1: premise clip sourcing failed (${err instanceof Error ? err.message : 'error'}); no premise credit claimed.` }));
    visualFallbackNotes.push(premise.note);
    if (premise.asset) {
      laneAssignments.set(0, { asset: premise.asset, rung: 'premise_youtube', sourceStartSec: 0, note: 'premise clip sourced via YouTube rung; licence unknown' });
      providersUsed.add('YouTube Video');
    }
  }
  // Batch 14E Instagram lane: a pasted-URL pull lands in materials as
  // third_party_reference, but the creator lane only assigns
  // creator_original material — so a pulled Instagram clip could
  // NEVER be used by auto generation, silently. Now a freshly pulled
  // clip (<=24h, the pull-then-generate workflow; older pulls are
  // disclosed as stale instead of being reused in every future reel)
  // is assigned to an uncovered scene, preferring non-hook scenes so
  // the scene-1 hook visual match does not replace it unscored.
  // Licence unknown, human approval is the control.
  {
    const nowMs = Date.now();
    const igCandidates = workspace.materials
      .filter(
        (m) =>
          m.origin === 'third_party_reference' &&
          m.mediaKind === 'video' &&
          m.mediaUrl &&
          (m.tags ?? []).includes('instagram_reel')
      )
      .filter((m) => verifyAssetRecord(workspace.id, m.mediaUrl, 'video').ok)
      .sort((a, b) => Date.parse(b.addedAt ?? '') - Date.parse(a.addedAt ?? ''));
    const fresh = igCandidates.filter(
      (m) => Number.isFinite(Date.parse(m.addedAt ?? '')) && nowMs - Date.parse(m.addedAt!) <= INSTAGRAM_PULL_FRESH_MS
    );
    const stale = igCandidates.filter((m) => !fresh.includes(m));
    if (stale.length > 0) {
      visualFallbackNotes.push(
        `Instagram: ${stale.length} previously pulled clip(s) in materials not assigned — pull is older than 24h (most recent ${stale[0].addedAt ?? 'unknown date'}); re-pull the reel URL in Studio to use it in this generation. Licence unknown either way.`
      );
    }
    if (fresh.length > 0) {
      const uncovered = scenes
        .map((_, idx) => idx)
        .filter((idx) => !laneAssignments.has(idx))
        .sort((a, b) => (a === 0 ? 1 : 0) - (b === 0 ? 1 : 0) || a - b);
      fresh.forEach((asset, k) => {
        const sceneIndex = uncovered[k];
        if (sceneIndex === undefined) {
          visualFallbackNotes.push(
            `Instagram: freshly pulled clip "${asset.title}" not assigned — every scene is already covered by creator/premise material.`
          );
          return;
        }
        laneAssignments.set(sceneIndex, {
          asset,
          rung: 'instagram',
          sourceStartSec: 0,
          note: `Instagram clip from pasted URL assigned (${asset.sourcePageUrl ?? asset.source}); licence unknown, human approval is the control`,
        });
        providersUsed.add('Instagram Reel');
      });
    }
  }
  // Batch 10B proof card: decided after creator/premise lane so real
  // material always wins; at most one scene, replacing stock/text-card.
  const proofDecision = decideProofCard({
    buyerDetail: params.buyerDetail,
    scenes,
    coveredSceneIndexes: new Set([
      ...laneAssignments.keys(),
      // A scene already bound to creator material is covered too.
      ...scenes.flatMap((sc, idx) => {
        const bound = sc.visualAssetId ? workspace.materials.find((m) => m.id === sc.visualAssetId) : undefined;
        return bound?.origin === 'creator_original' && bound.mediaUrl ? [idx] : [];
      }),
    ]),
  });
  if (params.buyerDetail?.trim()) visualFallbackNotes.push(proofDecision.note);
  const proofSceneIndex = proofDecision.kind === 'proof_card' ? proofDecision.sceneIndex : -1;
  // Batch 14E rung-firing disclosure: one run-level note in
  // visualFallbackNotes (-> generationRepairs) stating which sourcing
  // rungs can fire this run and which are not attempted, so a missing
  // YouTube/Instagram clip is never a silent skip. In particular
  // Instagram has NO auto rung (pasted-URL only, via the Studio pull),
  // the premise rung is scene-1-only and only fires when a premise
  // hook plan was supplied, and Pexels search exists but is not wired
  // into the auto candidate pool.
  {
    const providerStatus = stockProviderStatus();
    const premiseState = premiseRungFired
      ? 'premise YouTube attempted for scene 1 only (vision-verified or rejected disclosed above; quota budget at most 2 vision-lane calls, capped lane, protected reserve never drawn)'
      : params.premiseHook && laneAssignments.has(0)
        ? 'premise YouTube not attempted — creator material already covers scene 1'
        : params.premiseHook && !premiseYouTubeEnabled
          ? `premise YouTube not attempted — ${premiseYouTubeLane.reason}, although a premise hook plan was supplied`
          : 'premise YouTube not attempted — no premise hook plan supplied for this run (the pipeline supplies one only on the creator\'s explicit premise opt-in; a premise_clip hook family alone never downloads); scene 1 uses the generic ladder below';
    const genericState = genericYouTubeEnabled
      ? 'generic YouTube ON by explicit creator opt-in — tried per scene only after licensed stock fails, never on script-marked text-card scenes, stock-demotion-cap scenes, or scene 1 after a premise attempt; scene-1 generic candidates are vision-scored against the hook before acceptance (one vision call max, clear >= 0.45 / partial >= 0.65, rejected or unscored hook-cards disclosed); licence unknown, human approval is the control'
      : `generic YouTube OFF for this run — ${genericYouTubeLane.reason}; scenes that stock cannot fill become text cards and no YouTube search or download is attempted`;
    const proofState =
      proofDecision.kind === 'proof_card'
        ? `proof card assigned to scene ${proofDecision.sceneIndex + 1} from buyer-supplied figures`
        : params.buyerDetail?.trim()
          ? 'proof card not used (see proof-card note above)'
          : 'proof card not attempted — no buyer detail/figures supplied (figures are never invented)';
    visualFallbackNotes.push(
      `Sourcing rungs this run: ${premiseState}; ${genericState}; ` +
        'Instagram pasted-URL only (no public search API; no Instagram search is attempted in auto generation — a clip pulled in Studio within the last 24h is assigned to an uncovered scene, licence unknown); ' +
        `stock pool is Pixabay Video/Photo (${providerStatus.pixabay === 'configured' ? 'key configured' : 'PIXABAY_API_KEY not set — Pixabay searches return nothing, disclosed per search'}) + Openverse Image (keyless, ${mode === 'agency' ? 'commercial-licence filter on' : 'personal mode, no commercial filter'}) + Wikimedia Image (keyless, per-file licence verbatim) + Pexels Video (${providerStatus.pexels === 'configured' ? 'key configured, wired into the auto pool' : 'PEXELS_API_KEY not set — disclosed skip per search'}); ` +
        `${proofState}; designed hook/text card is the last rung.`
    );
  }
  const hasLaneMaterial = laneAssignments.size > 0;
  const stockCap = hasLaneMaterial ? Math.floor(scenes.length * (params.visualPolicy?.stockCapShare ?? 0.5)) : scenes.length;
  let stockUsed = 0;

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const sceneNumber = sc.sceneNumber || i + 1;
    // Concrete nouns the footage must show (Stage 2), else keywords from the description.
    const concreteNouns =
      sc.concreteNouns && sc.concreteNouns.length > 0
        ? sc.concreteNouns
        : extractVisualSearchKeywords(sc.visualDescription, reelTitle).split(/\s+/).filter(Boolean);
    const laneAssignment = laneAssignments.get(i);
    if (laneAssignment) {
      const verification = verifyAssetRecord(workspace.id, laneAssignment.asset.mediaUrl, laneAssignment.asset.mediaKind === 'image' ? 'image' : 'video');
      if (verification.ok) {
        // Batch 14E licence honesty guard (premise YouTube / Instagram
        // only; creator material keeps its own licence record).
        if (
          (laneAssignment.rung === 'premise_youtube' || laneAssignment.rung === 'instagram') &&
          (laneAssignment.asset.licence !== 'licence unknown' || laneAssignment.asset.commercialAllowed)
        ) {
          laneAssignment.asset.licence = 'licence unknown';
          laneAssignment.asset.commercialAllowed = false;
          visualFallbackNotes.push(
            `Scene ${sceneNumber}: ${laneAssignment.rung === 'instagram' ? 'Instagram' : 'premise YouTube'} asset licence corrected to licence unknown / commercial use not allowed (third-party reference; human approval is the control).`
          );
        }
        if (!workspace.materials.some((m)=>m.id===laneAssignment.asset.id)) workspace.materials.unshift(laneAssignment.asset);
        resolvedScenes.push({
          ...sc,
          visualSourceType: laneAssignment.asset.origin,
          visualAssetId: laneAssignment.asset.id,
          // Batch 14E: 'instagram' is not yet in the ReelScene
          // fallbackRung union (src/types/studio.ts, coordinator-owned);
          // the runtime label is honest and no switch is exhaustive.
          fallbackRung: laneAssignment.rung as ReelScene['fallbackRung'],
          sourceStartSec: laneAssignment.sourceStartSec,
          visualIntent: 'literal',
        });
        sceneVisualRecords.push(buildVerifiedSceneRecord({ sceneIndex: sceneNumber, asset: laneAssignment.asset, verification }));
        visualFallbackNotes.push(`Scene ${sceneNumber}: ${laneAssignment.note}${laneAssignment.sourceStartSec ? ` from ${laneAssignment.sourceStartSec}s` : ''}; stock not searched.`);
        continue;
      }
      visualFallbackNotes.push(`Scene ${sceneNumber}: lane asset failed verification (${verification.reason}); fell through to stock/text card.`);
    }
    if (i === proofSceneIndex && proofDecision.kind === 'proof_card') {
      proofCardScenes.push(sceneNumber);
      resolvedScenes.push({
        ...sc,
        visualSourceType: 'proof_card',
        visualAssetId: undefined,
        visualIntent: 'textCard',
        fallbackRung: 'proof_card',
        proofCard: proofDecision.plan,
      });
      continue;
    }
    // Preserve creator_original uploaded image/video ONLY if it verifies on disk
    const existingAsset = sc.visualAssetId
      ? workspace.materials.find((m) => m.id === sc.visualAssetId)
      : undefined;
    if (
      existingAsset &&
      existingAsset.origin === 'creator_original' &&
      existingAsset.mediaUrl
    ) {
      const existingVerification = verifyAssetRecord(
        workspace.id,
        existingAsset.mediaUrl,
        existingAsset.mediaKind === 'image' ? 'image' : 'video'
      );
      if (existingVerification.ok) {
        resolvedScenes.push({
          ...sc,
          visualSourceType: 'creator_original',
          visualAssetId: existingAsset.id,
          fallbackRung: 'candidate',
        });
        sceneVisualRecords.push(
          buildVerifiedSceneRecord({
            sceneIndex: sceneNumber,
            asset: existingAsset,
            verification: existingVerification,
          })
        );
        if (existingAsset.mediaUrl) usedLocalMediaUrls.add(existingAsset.mediaUrl);
        continue;
      }
      // An unverified creator upload is not kept — fall through to stock sourcing.
    }

    const visualNeed: SceneVisualNeed = {
      concreteNouns,
      visualDescription: sc.visualDescription,
      onScreenCaption: sc.onScreenCaption,
      voiceoverLine: sc.voiceoverLine,
    };
    // Concrete nouns → semantic expansion → description → spoken line.
    // Later queries run only when earlier ones yield nothing usable
    // (licence-filtered or below the relevance threshold).
    const queries = buildSceneStockQueries(visualNeed, reelTitle);
    const primaryQuery = queries[0] || extractVisualSearchKeywords(sc.visualDescription, reelTitle);

    let cachedAsset: AssetProvenance | null = null;
    let fallbackRung: 'candidate' | 'requery' | 'youtube' = 'candidate';
    const errorsForScene: string[] = [];
    const candidateLog: NonNullable<ReelScene['candidateLog']> = [];
    // Licence rejections across all queries for this scene, disclosed
    // once (agency mode filters NC/ND/unknown at ranking time).
    const licenceRejectedLicences: string[] = [];
    let bestBelowThreshold: number | null = null;
    let bestHeldBackUnverified: number | null = null;
    // Batch 11B: once vision is quota-denied/unavailable for this
    // scene, later queries do not spend the lane again.
    let visionUnavailableForScene = false;
    let chosenVision: VisionScore | null = null;
    const visionNotesSeen = new Set<string>();
    // A scene the script marked as a text card is not searched at all.
    const stockCapReached = hasLaneMaterial && stockUsed >= stockCap;
    const wantsTextCard = sc.visualIntent === 'textCard' || stockCapReached;
    if (stockCapReached && sc.visualIntent !== 'textCard') {
      visualFallbackNotes.push(`Scene ${sceneNumber}: stock demoted — cap ${stockCap}/${scenes.length} stock scene(s) reached because creator/premise material exists; labelled text card instead of more stock, and the generic YouTube rung is demoted by the same cap (not attempted for this scene).`);
    }

    for (let qi = 0; !wantsTextCard && qi < queries.length; qi++) {
      const q = queries[qi];
      if (cachedAsset) break;
      // Batch 12A: total sourcing deadline spent -> no more queries
      // for this or later scenes; labelled text card, disclosed.
      if (budget.exhausted()) {
        budget.noteExhausted(`before stock queries for scene ${sceneNumber}`);
        errorsForScene.push('sourcing deadline budget exhausted — no further stock queries tried');
        break;
      }

      // Collect candidates across Pixabay Video, Pixabay Photo, and
      // Openverse Image. The full returned pool is ranked (ranking is
      // cheap; only the chosen candidate is downloaded), so licence
      // filtering and the relevance threshold see every option instead
      // of an arbitrary pre-slice.
      let candidates: StockCandidate[] = [];
      try {
        // Batch 14E: provider search failures/skips are collected, not
        // swallowed by catch(() => []). A thrown search (network,
        // timeout) lands in errorsForScene with its provider named;
        // a no-key / HTTP / tripped-host skip lands once per run in
        // visualFallbackNotes via onNote.
        const searchOpts = {
          sourcingBudget: budget,
          fetchImpl: params.fetchImpl,
          // Batch 33: searches share the download pinning injectables;
          // absent both, searches use the live pinned transport.
          pinnedResolver: params.pinnedResolver,
          pinnedConnector: params.pinnedConnector,
          onNote: (note: string) => {
            if (!providerSearchNotesSeen.has(note)) {
              providerSearchNotesSeen.add(note);
              visualFallbackNotes.push(note);
            }
          },
        };
        const searchOrDisclose = async (
          label: string,
          run: () => Promise<StockCandidate[]>
        ): Promise<StockCandidate[]> => {
          try {
            return await run();
          } catch (err) {
            errorsForScene.push(
              `${label} search failed (${err instanceof Error ? err.message : 'search error'}); treated as no candidates`
            );
            return [];
          }
        };
        const [pxVideos, pxPhotos, ovImages, wmImages, pexVideos] = await Promise.all([
          searchOrDisclose('Pixabay Video', () => searchPixabayVideos(q, searchOpts)),
          searchOrDisclose('Pixabay Photo', () => searchPixabayImages(q, searchOpts)),
          searchOrDisclose('Openverse Image', () =>
            searchOpenverseImages(q, { commercialOnly: mode === 'agency', ...searchOpts })
          ),
          searchOrDisclose('Wikimedia Image', () => searchWikimediaImages(q, searchOpts)),
          // 15 Dec 2026: Pexels wired into the auto pool (was
          // disclosed-not-wired); no key = disclosed skip, no candidates.
          searchOrDisclose('Pexels Video', () => searchPexelsVideos(q, searchOpts)),
        ]);

        // 18 Dec panel: Openverse anonymous 429 + Wikimedia AND-query
        // zeroed keyless pool. 21 Dec: shared concrete-noun ladder
        // (keylessQueryLadder — same as the smoke, incl. single-noun
        // last resort), rungs spaced for rate etiquette on a real
        // transport only (mocked transport resolves to no wait —
        // resolveKeylessPacing), budget re-checked per rung;
        // licences verbatim, never cleared.
        if (ovImages.length === 0 && wmImages.length === 0) {
          const ladder = wikimediaFallbackQueries(q).filter((x) => x !== q);
          const pacing = resolveKeylessPacing({
            sleepFn: params.keylessSleepFn,
            querySpacingMs: params.keylessQuerySpacingMs,
            fetchImpl: params.fetchImpl,
            pinnedResolver: params.pinnedResolver,
            pinnedConnector: params.pinnedConnector,
          });
          for (let rung = 0; rung < ladder.length; rung++) {
            if (budget.exhausted()) {
              budget.noteExhausted(`before keyless ladder rung for scene ${sceneNumber}`);
              break;
            }
            if (rung > 0 && pacing.spacingMs > 0) {
              await pacing.sleep(pacing.spacingMs);
            }
            const lq = ladder[rung];
            const got = await searchOrDisclose('Wikimedia Image', () => searchWikimediaImages(lq, searchOpts));
            visualFallbackNotes.push(`Keyless fallback: Openverse/Wikimedia 0 for "${q}"; Wikimedia ladder "${lq}" returned ${got.length}.`);
            if (got.length) { wmImages.push(...got); break; }
          }
        }
        // Prefer Pixabay motion video on even/hook scenes, mix photos
        // for pacing variety; order only breaks relevance ties.
        if (i % 2 === 0) {
          candidates.push(...pxVideos, ...pexVideos, ...pxPhotos, ...ovImages, ...wmImages);
        } else {
          candidates.push(...pxPhotos, ...ovImages, ...wmImages, ...pxVideos, ...pexVideos);
        }
      } catch (err) {
        errorsForScene.push(err instanceof Error ? err.message : 'search error');
      }

      // Licence first (agency/commercial): NC, ND, unknown and
      // unrecognised licences never reach ranking, so the scene fills
      // with a usable asset or falls through to the next query/rung.
      // Personal mode keeps every candidate (warn + attest later).
      const { usable, rejected } = partitionCandidatesByLicence(candidates, mode);
      for (const r of rejected) {
        licenceRejectedLicences.push(r.candidate.licence || 'licence unknown');
      }

      // Semantic relevance: exact specific nouns, core synonyms and
      // field terms score; one generic noun (face/fingers) cannot
      // pass a candidate alone. Below threshold = fall through.
      const ranked = rankStockCandidates(usable, visualNeed);
      if (ranked.length > 0 && !ranked[0].relevance.passesThreshold) {
        bestBelowThreshold = Math.max(bestBelowThreshold ?? -Infinity, ranked[0].relevance.score);
      }
      // Vision relevance (batch 5C): one batched Gemini call scores the
      // thumbnails of tag-passing candidates; below-threshold pictures
      // are rejected and the scene falls through to the next query /
      // YouTube rung / text card in the existing rung order.
      // Batch 11B: vision unavailable (quota exhausted, disabled, 429,
      // no scores) no longer ships any tag pass unseen. The unverified
      // floor (stockRelevance.decideStockShipOrFallback) decides:
      // exact-noun / corroborated core-synonym evidence ships
      // disclosed as tag-only; related-field/keyword/generic evidence
      // is held back and the scene falls through to the next query,
      // the YouTube rung, then the designed text/proof-card fallback.
      const tagPassing = ranked.filter((r) => r.relevance.passesThreshold);
      let ordered = tagPassing.map((r) => ({
        candidate: r.candidate,
        relevance: r.relevance,
        vision: null as VisionScore | null,
      }));
      let visionState: StockVisionState =
        params.stockVision === false
          ? 'disabled'
          : visionUnavailableForScene
            ? 'unavailable'
            : 'not_run';
      if (tagPassing.length > 0 && params.stockVision !== false && !visionUnavailableForScene) {
        // Batch 18: reservation happens inside the scorer, at the
        // point a provider call will actually be made (after cache/
        // key/thumbnail checks) — no spend when the lane doesn't run,
        // denial = no call. The wrapper records whether the scorer
        // honoured the contract.
        let reservationAsked = false;
        let reservationDenied = false;
        const reserveAttempt = () => {
          reservationAsked = true;
          const r = params.visionQuotaSpend
            ? params.visionQuotaSpend()
            : getSharedQuotaBudget().trySpend('vision');
          if (!r.allowed) reservationDenied = true;
          return r;
        };
        const scorer =
          params.visionScorer ??
          ((args: {
            candidates: StockCandidate[];
            need: SceneVisualNeed;
            reserveAttempt: (attempt: number) => { allowed: boolean; disclosure: string };
          }) => scoreStockCandidatesWithVision({
            ...args,
            // Batch 34 integration: thumbnails take the same transport
            // as the search that found them — injected fetch stays
            // disclosed-unpinned, absent stays DNS-pinned. Without
            // this the pinned thumbnail fetch bypassed the injected
            // transport and the quota reservation was never reached.
            thumbnailFetchImpl: params.fetchImpl,
            pinnedResolver: params.pinnedResolver,
            pinnedConnector: params.pinnedConnector,
          }));
        {
          const vision = await raceWithBudget(
            scorer({
              candidates: tagPassing.map((r) => r.candidate),
              need: visualNeed,
              reserveAttempt,
            }),
            budget,
            `scene ${sceneNumber} stock vision`
          ).catch(
            (err): VisionScoringResult => ({
              status: 'unavailable',
              scores: new Map(),
              note: `stock vision unavailable (${err instanceof Error ? err.message.slice(0, 120) : 'error'}); unverified relevance floor applied to tag evidence`,
              callsUsed: 0,
              cacheHits: 0,
            })
          );
          if (vision.callsUsed > 0 && !reservationAsked) {
            visualFallbackNotes.push(
              `Scene ${sceneNumber}: stock vision scorer reported ${vision.callsUsed} provider call(s) WITHOUT a quota reservation — unbudgeted call disclosed (scorer contract violation); vision lane accounting for this run is understated by that call.`
            );
          }
          if (vision.quotaDenied || reservationDenied) {
            visionUnavailableForScene = true;
          }
          if (!visionNotesSeen.has(vision.note)) {
            visionNotesSeen.add(vision.note);
            visualFallbackNotes.push(`Scene ${sceneNumber}: ${vision.note}.`);
          }
          if (vision.scores.size > 0) {
            visionState = 'scored';
            const applied = applyVisionRanking(tagPassing, vision.scores);
            // Unscored entries (no thumbnail) were not seen either:
            // they must clear the unverified floor to ship.
            const heldUnscored = applied.ordered.filter(
              (e) => !e.vision && !e.relevance.unverifiedFloor.passes
            );
            ordered = applied.ordered.filter(
              (e) => e.vision || e.relevance.unverifiedFloor.passes
            );
            if (heldUnscored.length > 0) {
              visualFallbackNotes.push(
                `Scene ${sceneNumber}: ${heldUnscored.length} unscored (no-thumbnail) candidate(s) held back below the unverified floor (${heldUnscored
                  .map((r) => `"${r.candidate.title.slice(0, 60)}" anchor ${r.relevance.anchor}`)
                  .join(', ')}); picture not seen, generic stock not shipped.`
              );
            }
            if (applied.visionRejected.length > 0) {
              visualFallbackNotes.push(
                `Scene ${sceneNumber}: vision rejected ${applied.visionRejected.length} tag-passing candidate(s) below the relevance threshold (${applied.visionRejected
                  .map((r) => `"${r.candidate.title.slice(0, 60)}" ${r.vision?.relevance.toFixed(2)}`)
                  .join(', ')}); ${ordered.length > 0 ? 'next candidate tried' : 'scene fell through to the next rung'}.`
              );
            }
          } else {
            visionState = 'unavailable';
            visionUnavailableForScene = true;
          }
        }
      }
      if (visionState !== 'scored' && tagPassing.length > 0) {
        // Proof-card scene was already assigned before this loop, so
        // a held-back scene here falls to the text card (or the
        // YouTube rung first, per the existing ladder).
        const decision = decideStockShipOrFallback({
          ranked,
          visionState,
          proofCardAvailable: false,
          // Batch 83: re-derive relevance from candidate+need.
          need: visualNeed,
        });
        ordered = decision.ship.map((r) => ({
          candidate: r.candidate,
          relevance: r.relevance,
          vision: null as VisionScore | null,
        }));
        if (decision.heldBack.length > 0) {
          bestHeldBackUnverified = decision.heldBack[0].relevance.score;
          const note = `unverified floor: ${decision.note}`;
          if (!visionNotesSeen.has(note)) {
            visionNotesSeen.add(note);
            visualFallbackNotes.push(`Scene ${sceneNumber}: ${note}.`);
          }
        } else if (decision.ship.length > 0) {
          const note = `unverified floor: ${decision.note}`;
          if (!visionNotesSeen.has(note)) {
            visionNotesSeen.add(note);
            visualFallbackNotes.push(`Scene ${sceneNumber}: ${note}.`);
          }
        }
      }
      // Top 5 per query are kept for the run view (5 is a PLACEHOLDER).
      const logged = ranked.slice(0, 5).map((r) => ({
        query: q,
        provider: r.candidate.provider,
        title: r.candidate.title,
        matchedNouns: r.relevance.matchedTerms,
        chosen: false,
      }));
      candidateLog.push(...logged);
      for (const { candidate: cand, vision } of ordered) {
        // Only tag-passing candidates that vision passed, or that
        // clear the unverified floor when vision did not score them,
        // reach here: irrelevant/generic stock is never used.
        if (usedUrls.has(cand.mediaUrl) || usedUrls.has(cand.sourcePageUrl)) continue;
        // Batch 12A: deadline spent ends the candidate stack;
        // a tripped host class skips only its own candidates —
        // other providers still get their ordinary fallthrough.
        if (budget.exhausted()) {
          budget.noteExhausted(`before further stock downloads for scene ${sceneNumber}`);
          errorsForScene.push('sourcing deadline budget exhausted — further stock candidates not tried');
          break;
        }
        if (budget.isTripped(hostClassForUrl(cand.mediaUrl, cand.provider))) {
          errorsForScene.push(
            `${cand.provider}: skipped — ${hostClassForUrl(cand.mediaUrl, cand.provider)} circuit breaker tripped this run`
          );
          continue;
        }
        try {
          const downloaded =
              await downloadAndCacheStockAsset({
                  creatorId: workspace.id,
                  candidate: cand,
                  sceneNumber,
                  sourcingBudget: budget,
                  fetchImpl: params.fetchImpl,
                  // Batch 31: probe gate follows the run mode; transport/
                  // probe disclosures land in the run's fallback notes.
                  mode,
                  probeRunner: params.probeRunner,
                  pinnedResolver: params.pinnedResolver,
                  pinnedConnector: params.pinnedConnector,
                  onDisclosure: (note) => {
                    if (/unpinned|unmeasured|warning/i.test(note)) {
                      visualFallbackNotes.push(`Scene ${sceneNumber}: ${note}`);
                    }
                  },
                });
          // downloadAndCacheStockAsset already verified on disk before returning;
          // re-check the recorded path so the record and the warning share one source.
          const verification = verifyAssetRecord(
            workspace.id,
            downloaded.mediaUrl,
            downloaded.mediaKind === 'image' ? 'image' : 'video'
          );
          if (!verification.ok) {
            errorsForScene.push(`${cand.provider}: downloaded file failed verification (${verification.reason})`);
            continue;
          }
          usedUrls.add(cand.mediaUrl);
          usedUrls.add(cand.sourcePageUrl);
          cachedAsset = downloaded;
          stockUsed += 1;
          chosenVision = vision;
          fallbackRung = qi === 0 ? 'candidate' : 'requery';
          providersUsed.add(cand.provider);
          const loggedEntry = logged.find(
            (l) => l.provider === cand.provider && l.title === cand.title
          );
          if (loggedEntry) loggedEntry.chosen = true;
          if (
            mode === 'personal' &&
            (hasNonCommercialTerm(cand.licence) || hasNoDerivativesTerm(cand.licence))
          ) {
            visualFallbackNotes.push(
              `Scene ${sceneNumber}: personal mode kept a ${cand.licence} asset — rights not verified for commercial/agency use; licence recorded on the asset.`
            );
          }
          sceneVisualRecords.push(
            buildVerifiedSceneRecord({ sceneIndex: sceneNumber, asset: downloaded, verification })
          );
          break;
        } catch (dlErr) {
          errorsForScene.push(
            `${cand.provider}: ${dlErr instanceof Error ? dlErr.message : 'download error'}`
          );
        }
      }
    }

    if (licenceRejectedLicences.length > 0) {
      const uniqueLicences = Array.from(new Set(licenceRejectedLicences)).join(', ');
      visualFallbackNotes.push(
        `Scene ${sceneNumber}: filtered ${licenceRejectedLicences.length} stock candidate(s) at sourcing time whose licence does not allow agency/commercial use (${uniqueLicences}); ${cachedAsset ? 'scene filled with a usable asset' : 'scene fell through to the next rung'}.`
      );
    }
    if (!cachedAsset && bestBelowThreshold !== null) {
      errorsForScene.push(
        `stock candidates below the relevance threshold (best score ${bestBelowThreshold}) — irrelevant stock not used`
      );
    }
    if (!cachedAsset && bestHeldBackUnverified !== null) {
      errorsForScene.push(
        `tag-passing stock held back below the unverified floor with vision unavailable (best held-back relevance ${bestHeldBackUnverified}) — generic stock not shipped unseen; designed fallback used`
      );
    }

    // Batch 14E + blocker B: a premise attempt only happened when
    // the premise downloading opt-in was on (the premise gate
    // above). A supplied premise plan without opt-in does not
    // count as "attempted", so it neither blocks the generic rung
    // on a false premise nor discloses a misleading reason.
    const premiseAttemptedSceneOne =
      i === 0 && Boolean(params.premiseHook) && !laneAssignments.has(0) && premiseYouTubeEnabled;
    if (premiseAttemptedSceneOne) {
      visualFallbackNotes.push(
        cachedAsset
          ? 'Scene 1: generic YouTube rung skipped after premise verification did not accept a clip; licensed stock filled the hook scene instead.'
          : 'Scene 1: generic YouTube rung skipped after premise verification did not accept a clip — an unverified unrelated clip must not fill the hook scene.'
      );
    }
    if (
      !cachedAsset && !wantsTextCard && genericYouTubeEnabled && !premiseAttemptedSceneOne &&
      (budget.exhausted() || budget.isTripped(HOST_CLASS_YOUTUBE_DOWNLOAD))
    ) {
      // Batch 12A: do not even enter the YouTube rung when the total
      // deadline is spent or its download host class already hung
      // this run — labelled text card, disclosed, critique preserved.
      if (budget.exhausted()) budget.noteExhausted(`before the scene ${sceneNumber} YouTube rung`);
      visualFallbackNotes.push(
        `Scene ${sceneNumber}: YouTube rung skipped (${budget.exhausted() ? 'sourcing deadline budget exhausted' : 'youtube-download circuit breaker tripped earlier this run'}); fell back to a labelled text card.`
      );
    } else if (!cachedAsset && !wantsTextCard && genericYouTubeEnabled && !premiseAttemptedSceneOne) {
      // YouTube rung (2026-12-12): a REAL rung after licensed stock and
      // before the text card — never searched-but-skipped. The old lane's
      // rank-loop break killed late rungs; this rung runs regardless of
      // how the stock ranking ended. Licence unknown; human approval is
      // the control. Failures disclose and fall through to the text card.
      const rung =
        params.youtubeRung ??
        (async (args) => {
          const { sourceYouTubeClipForScene } = await import('./videoSourcing');
          return sourceYouTubeClipForScene({
            workspace: args.workspace,
            sceneNumber: args.sceneNumber,
            query: args.query,
            durationSec: args.durationSec,
            hookScoreText: args.hookScoreText,
            concreteNouns: args.concreteNouns,
            deps: { sourcingBudget: args.sourcingBudget, fetchImpl: params.fetchImpl, pinnedResolver: params.pinnedResolver, pinnedConnector: params.pinnedConnector },
          });
        });
      const youtubeQuery = queries[1] || queries[0] || primaryQuery || reelTitle;
      // Batch 15A: scene-1 generic candidates are hook-scored in
      // the rung (one vision call max). Real hook text when the
      // pipeline supplies it; otherwise scene 1's caption +
      // description, disclosed as scene-1 text in the note below.
      const hookScoreText =
        i === 0
          ? (params.hookText?.trim() ||
              `${sc.onScreenCaption ?? ''} ${sc.visualDescription ?? ''}`.trim() ||
              reelTitle)
          : undefined;
      const youtube = await rung({
        workspace,
        sceneNumber,
        query: youtubeQuery,
        durationSec: sc.durationSec || 3,
        hookScoreText,
        concreteNouns: i === 0 ? concreteNouns : undefined,
        // Batch 12A: one scene's YouTube fallback gets at most 60s
        // of the shared total, so it cannot starve later scenes.
        sourcingBudget: budget.child(
          SOURCING_PER_SCENE_YOUTUBE_BUDGET_MS,
          `scene ${sceneNumber} YouTube sourcing`
        ),
      }).catch((err) => ({
        asset: null,
        note: `Scene ${sceneNumber}: YouTube rung failed (${err instanceof Error ? err.message : 'unknown error'}).`,
      }));
      visualFallbackNotes.push(youtube.note);
      if (youtube.asset) {
        // Batch 14E: verify BEFORE accepting. Previously the asset was
        // recorded (provider, candidate log, scene visual record) even
        // when on-disk verification failed; only the final pass turned
        // the scene into a text card, leaving a bogus verified record.
        const verification = verifyAssetRecord(
          workspace.id,
          youtube.asset.mediaUrl,
          'video'
        );
        if (!verification.ok) {
          visualFallbackNotes.push(
            `Scene ${sceneNumber}: YouTube rung returned an asset that failed on-disk verification (${verification.reason}); not used and not credited — fell back to a labelled text card.`
          );
        } else {
          // Licence honesty guard: a YouTube clip is always licence
          // unknown / not commercially allowed, whatever a rung
          // implementation recorded.
          if (youtube.asset.licence !== 'licence unknown' || youtube.asset.commercialAllowed) {
            youtube.asset.licence = 'licence unknown';
            youtube.asset.commercialAllowed = false;
            visualFallbackNotes.push(
              `Scene ${sceneNumber}: YouTube asset licence corrected to licence unknown / commercial use not allowed (third-party reference; human approval is the control).`
            );
          }
          cachedAsset = youtube.asset;
          fallbackRung = 'youtube';
          providersUsed.add('YouTube Video');
          // Batch 15A: carry the hook score onto the scene as
          // visionRelevance so the post-sourcing hook visual match
          // can keep a scored clip instead of always hook-carding
          // generic scene-1 YouTube. A rung that returns scene-1
          // footage without a score (injected/legacy) stays
          // unscored and disclosed — the hook gate will card it.
          if (i === 0 && youtube.hookVisualScore?.status === 'kept' && youtube.hookVisualScore.relevance !== null) {
            chosenVision = {
              candidateId: youtube.asset.id,
              relevance: youtube.hookVisualScore.relevance,
              focal: null,
              reason: youtube.hookVisualScore.reason,
              fromCache: false,
            };
            if (!params.hookText?.trim()) {
              visualFallbackNotes.push(
                'Scene 1: generic YouTube hook score was measured against scene-1 caption/description text (no hook text supplied to sourcing); relevance disclosed above, no premise credit claimed.'
              );
            }
          } else if (i === 0) {
            visualFallbackNotes.push(
              'Scene 1: generic YouTube clip returned without a hook vision score; it is unscored, so the post-sourcing hook visual match will replace it with the designed hook card unless creator/proof material covers scene 1. No footage credit claimed for the hook.'
            );
          }
          candidateLog.push({
            query: youtubeQuery,
            provider: 'YouTube Video',
            title: youtube.asset.title,
            matchedNouns: [],
            chosen: true,
          });
          sceneVisualRecords.push(
            buildVerifiedSceneRecord({ sceneIndex: sceneNumber, asset: youtube.asset, verification })
          );
        }
      }
    }

    // Batch 14E: stock-rung failure reasons were previously dropped
    // whenever a later rung filled the scene (they only surfaced,
    // truncated to two, inside the text-card note).
    if (cachedAsset && errorsForScene.length > 0) {
      visualFallbackNotes.push(
        `Scene ${sceneNumber}: stock rung did not fill this scene cleanly (${errorsForScene.slice(0, 2).join('; ')}${errorsForScene.length > 2 ? `; +${errorsForScene.length - 2} more stock attempt failure(s)` : ''}); scene filled by the ${fallbackRung === 'youtube' ? 'generic YouTube' : 'stock'} rung.`
      );
    }
    if (!cachedAsset) {
      // Fallback ladder, last rung: a text card. The caption itself becomes
      // kinetic typography on a plain background — an honest result, not
      // irrelevant stock and never a black screen. v4 guard audit: this
      // rung applies even when the recipe disallows text cards. A recipe
      // preference must not terminally kill a generation whose script,
      // voice and critique can still be judged; the fallback is labelled
      // in visualFallbackNotes/generationRepairs and approval stays gated.
      textCardScenes.push(sceneNumber);
      visualFallbackNotes.push(
        sc.visualIntent === 'textCard'
          ? `Scene ${sceneNumber}: script marked this scene as a text card; no stock search was run and the generic YouTube rung was not attempted for this scene${textCardAllowed ? '' : ' (recipe disallows text cards — fallback disclosed, approval still gated)'}.`
          : stockCapReached ? `Scene ${sceneNumber}: text card by stock-demotion cap (see above); generic YouTube rung not attempted for this scene.` : `Scene ${sceneNumber}: no verified visual could be sourced (${errorsForScene.slice(0, 2).join('; ') || 'no downloadable visual returned'}${errorsForScene.length > 2 ? `; +${errorsForScene.length - 2} more attempt failure(s)` : ''}); fell back to a labelled text card${textCardAllowed ? '' : ' (recipe disallows text cards — fallback disclosed, approval still gated)'}.`
      );
      resolvedScenes.push({
        ...sc,
        visualSourceType: 'text_card',
        visualAssetId: undefined,
        visualIntent: 'textCard',
        fallbackRung: 'text_card',
        candidateLog,
      });
      continue;
    }

    if (!workspace.materials.some((m) => m.id === cachedAsset!.id)) {
      workspace.materials.unshift(cachedAsset);
    }
    fetchedAssets.push(cachedAsset);
    if (chosenVision) {
      visualFallbackNotes.push(
        `Scene ${sceneNumber}: vision relevance ${chosenVision.relevance.toFixed(2)} for chosen visual${chosenVision.focal ? `; focal point (${chosenVision.focal.x.toFixed(2)}, ${chosenVision.focal.y.toFixed(2)}) recorded for focal-biased crop` : '; no focal point identified, centre crop'}.`
      );
    }
    resolvedScenes.push({
      ...sc,
      visualSourceType: cachedAsset.origin,
      visualAssetId: cachedAsset.id,
      fallbackRung,
      candidateLog,
      // Batch 5C: vision focal point rides on the scene for the render
      // crop. ReelScene has no typed field yet (shared types file is
      // outside this workstream); serverRender reads it defensively.
      ...(chosenVision?.focal
        ? ({ focalPoint: chosenVision.focal } as { focalPoint: FocalPoint })
        : {}),
      ...(chosenVision
        ? ({ visionRelevance: chosenVision.relevance } as { visionRelevance: number })
        : {}),
    } as ReelScene);
  }

  // Final verification: a scene whose recorded asset no longer verifies
  // on disk becomes a labelled text card instead of terminally failing
  // the whole generation (v4 guard audit). A black screen is still
  // impossible: every returned scene has either a verified file or is
  // an explicit text card.
  const verifiedScenes = resolvedScenes.map((sc) => {
    if (sc.visualSourceType === 'text_card' || sc.visualSourceType === 'proof_card') return sc;
    const asset = workspace.materials.find((m) => m.id === sc.visualAssetId);
    const verification = asset
      ? verifyAssetRecord(
          workspace.id,
          asset.mediaUrl,
          asset.mediaKind === 'image' ? 'image' : 'video'
        )
      : null;
    if (asset && verification?.ok) return sc;
    if (!textCardScenes.includes(sc.sceneNumber)) textCardScenes.push(sc.sceneNumber);
    visualFallbackNotes.push(
      `Scene ${sc.sceneNumber}: sourced visual failed final on-disk verification (${asset ? verification?.reason ?? 'unverified' : 'no recorded asset'}); fell back to a labelled text card.`
    );
    return {
      ...sc,
      visualSourceType: 'text_card' as const,
      visualAssetId: undefined,
      visualIntent: 'textCard' as const,
      fallbackRung: 'text_card' as const,
    };
  });

  // Batch 11: stamp needs-buyer-input placeholders (exact shot
  // instruction) on scenes not covered by verified creator material.
  const stampedScenes = verifiedScenes.map((sc, idx) => {
    const ph = creatorPlaceholderScenes.find((x) => x.sceneIndex === idx);
    if (!ph || sc.fallbackRung === 'creator') return sc;
    return { ...sc, creatorPlaceholder: ph };
  });
  // Batch 12A: surface every unconsumed deadline/breaker disclosure
  // (child rungs consume their own into their notes; stock search/
  // download trips and total-deadline exhaustion land here).
  // geminiPipeline copies visualFallbackNotes into generationRepairs.
  visualFallbackNotes.push(...budget.consumeNotes());
  visualFallbackNotes.push(visualShareSummary(stampedScenes).note);
  return {
    scenes: stampedScenes,
    fetchedAssets,
    providersUsed: Array.from(providersUsed),
    sceneVisualRecords,
    textCardScenes,
    proofCardScenes,
    visualFallbackNotes,
  };
}
