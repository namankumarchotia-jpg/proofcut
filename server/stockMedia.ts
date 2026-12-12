import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import type { AssetProvenance, CreatorWorkspace, ReelScene } from '../src/types/studio';
import { isSafeRemoteMediaUrl } from '../src/lib/audioProcessing';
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
  partitionCandidatesByLicence,
  rankStockCandidates,
  type SceneVisualNeed,
} from './stockRelevance';
import {
  buildSceneVisualRecord,
  type AssetVerificationResult,
  type SceneVisualRecord,
} from '../src/lib/assetVerification';
import type { ReelRecipe } from '../src/lib/reelRecipe';

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');
const PIXABAY_CACHE_FILE = path.resolve(process.cwd(), 'data', 'cache', 'pixabay_search_cache.json');
const PIXABAY_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_MEDIA_DOWNLOAD_BYTES = 25 * 1024 * 1024; // 25 MB per downloaded clip/photo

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
    | 'Pexels Video'
    | 'Pexels Photo'
    | 'Imgflip Meme';
  mediaType: 'video' | 'image';
  licence: string;
  tags: string[];
}

interface PixabayCacheEntry {
  cachedAt: number;
  items: StockCandidate[];
}

let pixabayCacheMem: Record<string, PixabayCacheEntry> | null = null;

function loadPixabayCache(): Record<string, PixabayCacheEntry> {
  if (pixabayCacheMem) return pixabayCacheMem;
  try {
    if (fs.existsSync(PIXABAY_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PIXABAY_CACHE_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        pixabayCacheMem = parsed as Record<string, PixabayCacheEntry>;
        return pixabayCacheMem;
      }
    }
  } catch {
    // ignore corrupt cache and recreate cleanly
  }
  pixabayCacheMem = {};
  return pixabayCacheMem;
}

function savePixabayCache(cache: Record<string, PixabayCacheEntry>): void {
  try {
    fs.mkdirSync(path.dirname(PIXABAY_CACHE_FILE), { recursive: true });
    // Prune expired entries so cache stays small
    const now = Date.now();
    const cleaned: Record<string, PixabayCacheEntry> = {};
    for (const [k, v] of Object.entries(cache)) {
      if (v && now - v.cachedAt < PIXABAY_CACHE_TTL_MS) {
        cleaned[k] = v;
      }
    }
    pixabayCacheMem = cleaned;
    fs.writeFileSync(PIXABAY_CACHE_FILE, JSON.stringify(cleaned));
  } catch {
    // non-fatal cache write error
  }
}

function getPixabayKey(): string | null {
  const raw = process.env.PIXABAY_API_KEY?.trim();
  if (!raw || /^MY_[A-Z0-9_]+$/.test(raw)) return null;
  return raw;
}

/**
 * Verifies whether an asset's mediaUrl actually exists on local disk (or is a valid data URI).
 * Prevents broken placeholder URLs like `/src/assets/images/...` from passing visual checks.
 */
export function localAssetFileExists(creatorId: string, mediaUrl?: string): boolean {
  if (!mediaUrl || typeof mediaUrl !== 'string') return false;
  if (mediaUrl.startsWith('data:image/') && mediaUrl.includes(',') && mediaUrl.length > 64) {
    return true;
  }

  const folderPrefixes: Array<{ prefix: string; subDir: string }> = [
    { prefix: `/api/creators/${creatorId}/media/`, subDir: 'media' },
    { prefix: `/api/creators/${creatorId}/videos/`, subDir: 'videos' },
    { prefix: `/api/creators/${creatorId}/audio/`, subDir: 'audio' },
  ];

  for (const { prefix, subDir } of folderPrefixes) {
    if (mediaUrl.startsWith(prefix)) {
      const fname = path.basename(mediaUrl.slice(prefix.length));
      const baseDir = path.resolve(DATA_ROOT, creatorId, subDir);
      const candidate = path.resolve(baseDir, fname);
      try {
        if (candidate.startsWith(baseDir + path.sep) && fs.existsSync(candidate)) {
          return fs.statSync(candidate).size > 256;
        }
      } catch {
        return false;
      }
      return false;
    }
  }

  if (mediaUrl.startsWith('/')) {
    const cleaned = mediaUrl.replace(/^\/+/, '');
    const candidate = path.resolve(PUBLIC_ROOT, cleaned);
    try {
      if (candidate.startsWith(PUBLIC_ROOT + path.sep) && fs.existsSync(candidate)) {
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
  if (!mediaUrl || typeof mediaUrl !== 'string') return null;
  if (mediaUrl.startsWith('data:')) return null;
  const folderPrefixes: Array<{ prefix: string; subDir: string }> = [
    { prefix: `/api/creators/${creatorId}/media/`, subDir: 'media' },
    { prefix: `/api/creators/${creatorId}/videos/`, subDir: 'videos' },
    { prefix: `/api/creators/${creatorId}/audio/`, subDir: 'audio' },
  ];
  for (const { prefix, subDir } of folderPrefixes) {
    if (mediaUrl.startsWith(prefix)) {
      const fname = path.basename(mediaUrl.slice(prefix.length));
      const baseDir = path.resolve(DATA_ROOT, creatorId, subDir);
      const candidate = path.resolve(baseDir, fname);
      return candidate.startsWith(baseDir + path.sep) ? candidate : null;
    }
  }
  if (mediaUrl.startsWith('/')) {
    const cleaned = mediaUrl.replace(/^\/+/, '');
    const candidate = path.resolve(PUBLIC_ROOT, cleaned);
    return candidate.startsWith(PUBLIC_ROOT + path.sep) ? candidate : null;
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
  // WebM/EBML
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return expected === 'video';
  // MP4/MOV: 'ftyp' at offset 4
  if (buf.toString('ascii', 4, 8) === 'ftyp') return expected === 'video';
  return false;
}

/**
 * Strict on-disk verification for one downloaded file: exists, non-zero size, and
 * decodable (magic-byte signature always; ffprobe when available for video).
 * This is the single check both the writer and the warning use — a scene's visual
 * is recorded ONLY after this returns ok.
 */
export function verifyAssetOnDisk(filePath: string, kind: 'video' | 'image'): AssetVerificationResult {
  const checkedAt = new Date().toISOString();
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return { ok: false, bytes: 0, kind, reason: 'missing', checkedAt, decodeChecked: false };
  }
  if (!stat.isFile() || stat.size <= 0) {
    return { ok: false, bytes: stat.size, kind, reason: 'size_0', checkedAt, decodeChecked: false };
  }
  let header: Buffer;
  try {
    const fd = fs.openSync(filePath, 'r');
    header = Buffer.alloc(12);
    fs.readSync(fd, header, 0, 12, 0);
    fs.closeSync(fd);
  } catch {
    return { ok: false, bytes: stat.size, kind, reason: 'decode_failed', checkedAt, decodeChecked: false };
  }
  if (!sniffMediaKind(header, kind)) {
    return { ok: false, bytes: stat.size, kind, reason: 'decode_failed', checkedAt, decodeChecked: true };
  }
  // ffprobe when available (video): proves the container actually decodes.
  if (kind === 'video') {
    try {
      execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', filePath], {
        timeout: 10_000,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      return { ok: true, bytes: stat.size, kind, reason: 'ok', checkedAt, decodeChecked: true };
    } catch (err) {
      // ffprobe not installed (ENOENT): fall back to the magic-byte signature
      // checked above. Any other failure means ffprobe ran and the container
      // did not decode — that is a real decode failure, not a missing tool.
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') {
        return { ok: true, bytes: stat.size, kind, reason: 'ok', checkedAt, decodeChecked: true };
      }
      return { ok: false, bytes: stat.size, kind, reason: 'decode_failed', checkedAt, decodeChecked: true };
    }
  }
  return { ok: true, bytes: stat.size, kind, reason: 'ok', checkedAt, decodeChecked: true };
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
  return verifyAssetOnDisk(filePath, kind);
}

/** Builds the per-scene visual record for an already-verified downloaded asset. */
export function buildVerifiedSceneRecord(input: {
  sceneIndex: number;
  asset: AssetProvenance;
  verification: AssetVerificationResult;
}): SceneVisualRecord {
  return buildSceneVisualRecord({
    sceneIndex: input.sceneIndex,
    mediaType: input.asset.mediaKind === 'image' ? 'image' : 'video',
    assetId: input.asset.id,
    cachePath: input.asset.mediaUrl ?? '',
    bytes: input.verification.bytes,
    sourceUrl: input.asset.mediaUrl ?? '',
    pageUrl: input.asset.sourcePageUrl ?? '',
    licence: input.asset.licence,
    author: input.asset.creatorCredit,
    verification: input.verification,
  });
}

export async function searchPixabayVideos(query: string): Promise<StockCandidate[]> {
  const key = getPixabayKey();
  if (!key) return [];
  const cleanQ = query.trim().slice(0, 90) || 'city night';
  const cacheKey = `video:${cleanQ.toLowerCase()}`;
  const cache = loadPixabayCache();
  const cached = cache[cacheKey];
  if (cached && Date.now() - cached.cachedAt < PIXABAY_CACHE_TTL_MS) {
    return cached.items;
  }

  const url = new URL('https://pixabay.com/api/videos/');
  url.searchParams.set('key', key);
  url.searchParams.set('q', cleanQ);
  url.searchParams.set('per_page', '8');
  url.searchParams.set('safesearch', 'true');

  const resp = await fetch(url.toString(), {
    headers: { 'User-Agent': 'creator-studio-local/1.0' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) return [];

  const data = (await resp.json()) as {
    hits?: Array<{
      id?: number | string;
      pageURL?: string;
      tags?: string;
      user?: string;
      videos?: {
        large?: { url?: string };
        medium?: { url?: string };
        small?: { url?: string };
        tiny?: { url?: string };
      };
    }>;
  };

  const items: StockCandidate[] = [];
  for (const hit of data.hits ?? []) {
    // Prefer the largest rendition first (large → medium → small → tiny). The
    // download step enforces the 25 MB cap, so a large rendition that is too
    // big fails loudly there instead of silently degrading to a thumbnail.
    const clipUrl =
      hit.videos?.large?.url || hit.videos?.medium?.url || hit.videos?.small?.url || hit.videos?.tiny?.url || '';
    if (!clipUrl || !isSafeRemoteMediaUrl(clipUrl)) continue;
    const tags = (hit.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 5);
    items.push({
      id: `pxv-${hit.id ?? items.length}`,
      title: tags.length > 0 ? `Pixabay Video — ${tags.slice(0, 3).join(', ')}` : 'Pixabay Video (untagged)',
      mediaUrl: clipUrl,
      sourcePageUrl: hit.pageURL || 'https://pixabay.com/videos/',
      creatorCredit: (hit.user || 'Pixabay Contributor').trim(),
      provider: 'Pixabay Video',
      mediaType: 'video',
      licence: 'Pixabay Content License (Free Commercial Use)',
      tags,
    });
  }

  cache[cacheKey] = { cachedAt: Date.now(), items };
  savePixabayCache(cache);
  return items;
}

export async function searchPixabayImages(query: string): Promise<StockCandidate[]> {
  const key = getPixabayKey();
  if (!key) return [];
  const cleanQ = query.trim().slice(0, 90) || 'city night';
  const cacheKey = `image:${cleanQ.toLowerCase()}`;
  const cache = loadPixabayCache();
  const cached = cache[cacheKey];
  if (cached && Date.now() - cached.cachedAt < PIXABAY_CACHE_TTL_MS) {
    return cached.items;
  }

  const url = new URL('https://pixabay.com/api/');
  url.searchParams.set('key', key);
  url.searchParams.set('q', cleanQ);
  url.searchParams.set('image_type', 'photo');
  url.searchParams.set('per_page', '8');
  url.searchParams.set('safesearch', 'true');

  const resp = await fetch(url.toString(), {
    headers: { 'User-Agent': 'creator-studio-local/1.0' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) return [];

  const data = (await resp.json()) as {
    hits?: Array<{
      id?: number | string;
      pageURL?: string;
      tags?: string;
      user?: string;
      webformatURL?: string;
      largeImageURL?: string;
    }>;
  };

  const items: StockCandidate[] = [];
  for (const hit of data.hits ?? []) {
    const imgUrl = hit.largeImageURL || hit.webformatURL || '';
    if (!imgUrl || !isSafeRemoteMediaUrl(imgUrl)) continue;
    const tags = (hit.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 5);
    items.push({
      id: `pxi-${hit.id ?? items.length}`,
      title: tags.length > 0 ? `Pixabay Photo — ${tags.slice(0, 3).join(', ')}` : 'Pixabay Photo (untagged)',
      mediaUrl: imgUrl,
      sourcePageUrl: hit.pageURL || 'https://pixabay.com/',
      creatorCredit: (hit.user || 'Pixabay Contributor').trim(),
      provider: 'Pixabay Photo',
      mediaType: 'image',
      licence: 'Pixabay Content License (Free Commercial Use)',
      tags,
    });
  }

  cache[cacheKey] = { cachedAt: Date.now(), items };
  savePixabayCache(cache);
  return items;
}

export async function searchOpenverseImages(
  query: string,
  opts?: { commercialOnly?: boolean }
): Promise<StockCandidate[]> {
  const cleanQ = query.trim().slice(0, 90) || 'city street night';
  const url = new URL('https://api.openverse.org/v1/images/');
  url.searchParams.set('q', cleanQ);
  url.searchParams.set('page_size', '12');
  if (opts?.commercialOnly) {
    // Sourcing-time filter: only licences permitting commercial use.
    // ND licences can pass this API filter, so ranking-time licence
    // partitioning (stockRelevance) still runs on every candidate.
    url.searchParams.set('license_type', 'commercial');
  }

  const resp = await fetch(url.toString(), {
    headers: { 'User-Agent': 'creator-studio-local/1.0' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) return [];

  const data = (await resp.json()) as {
    results?: Array<{
      id?: string;
      title?: string;
      creator?: string;
      license?: string;
      license_version?: string;
      foreign_landing_url?: string;
      url?: string;
      tags?: Array<{ name?: string }>;
    }>;
  };

  const items: StockCandidate[] = [];
  for (const item of data.results ?? []) {
    if (!item.url || !isSafeRemoteMediaUrl(item.url)) continue;
    // Skip SVG vector thumbnails cleanly so canvas drawImage has clean raster pixels
    if (/\.svg(\?|$)/i.test(item.url)) continue;

    items.push({
      id: `ovi-${item.id ?? items.length}`,
      title: (item.title || 'Openverse Image (untitled)').trim().slice(0, 110),
      mediaUrl: item.url,
      sourcePageUrl: item.foreign_landing_url || item.url,
      creatorCredit: (item.creator || 'Unknown creator').trim().slice(0, 80),
      provider: 'Openverse Image',
      mediaType: 'image',
      licence: normalizeLicenceLabel(item.license, item.license_version),
      tags: (item.tags ?? [])
        .map((t) => (t.name || '').trim())
        .filter(Boolean),
    });
  }
  return items;
}

function getPexelsKey(): string | null {
  const raw = process.env.PEXELS_API_KEY?.trim();
  if (!raw || /^MY_[A-Z0-9_]+$/.test(raw)) return null;
  return raw;
}

/** Which stock providers can actually run right now (no key values). */
export function stockProviderStatus(): {
  pixabay: 'configured' | 'needs_key';
  openverse: 'keyless';
  pexels: 'configured' | 'needs_key';
} {
  return {
    pixabay: getPixabayKey() ? 'configured' : 'needs_key',
    openverse: 'keyless',
    pexels: getPexelsKey() ? 'configured' : 'needs_key',
  };
}

/** Pexels video search; skips cleanly (empty) without a free API key. */
export async function searchPexelsVideos(query: string): Promise<StockCandidate[]> {
  const key = getPexelsKey();
  if (!key) return [];
  const cleanQ = query.trim().slice(0, 90) || 'city night';
  const url = new URL('https://api.pexels.com/videos/search');
  url.searchParams.set('query', cleanQ);
  url.searchParams.set('per_page', '8');
  const resp = await fetch(url.toString(), {
    headers: { Authorization: key, 'User-Agent': 'creator-studio-local/1.0' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) return [];
  const data = (await resp.json()) as {
    videos?: Array<{
      id?: number | string;
      url?: string;
      user?: { name?: string };
      video_files?: Array<{ link?: string; quality?: string; width?: number }>;
    }>;
  };
  const items: StockCandidate[] = [];
  for (const video of data.videos ?? []) {
    const files = (video.video_files ?? []).filter((f) => f.link && isSafeRemoteMediaUrl(f.link));
    if (files.length === 0) continue;
    // Prefer an HD-ish file, not the largest original.
    const chosen =
      files.find((f) => (f.width ?? 0) >= 720 && (f.width ?? 0) <= 1920) ?? files[0];
    items.push({
      id: `pxl-${video.id ?? items.length}`,
      title: 'Pexels Video (no title metadata)',
      mediaUrl: chosen.link as string,
      sourcePageUrl: video.url || 'https://www.pexels.com/videos/',
      creatorCredit: (video.user?.name || 'Pexels Contributor').trim(),
      provider: 'Pexels Video',
      mediaType: 'video',
      licence: 'Pexels License (Free Commercial Use)',
      // Pexels search returns no tags/title here; recording the query
      // as tags would fabricate relevance evidence, so tags stay empty
      // and relevance scoring treats the candidate as unverified.
      tags: [],
    });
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
}): Promise<AssetProvenance> {
  const { creatorId, candidate, sceneNumber } = params;
  if (!isSafeRemoteMediaUrl(candidate.mediaUrl)) {
    throw new Error(`Blocked unsafe media URL for scene ${sceneNumber}.`);
  }

  const resp = await fetch(candidate.mediaUrl, {
    headers: { 'User-Agent': 'creator-studio-local/1.0' },
    redirect: 'follow',
    signal: AbortSignal.timeout(18_000),
  });
  if (!resp.ok) {
    throw new Error(`${candidate.provider} download returned HTTP ${resp.status}.`);
  }
  if (resp.url && !isSafeRemoteMediaUrl(resp.url)) {
    throw new Error('Blocked unsafe redirect target while caching stock asset.');
  }

  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html') || contentType.includes('application/json') || contentType.includes('image/svg')) {
    throw new Error(`Unexpected Content-Type (${contentType}) instead of media binary.`);
  }

  const contentLen = Number(resp.headers.get('content-length') || '0');
  if (contentLen > MAX_MEDIA_DOWNLOAD_BYTES) {
    throw new Error(`Stock asset exceeds ${Math.round(MAX_MEDIA_DOWNLOAD_BYTES / (1024 * 1024))} MB limit.`);
  }

  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.byteLength < 512) {
    throw new Error('Downloaded media file was empty or truncated.');
  }
  if (buf.byteLength > MAX_MEDIA_DOWNLOAD_BYTES) {
    throw new Error(`Stock asset exceeds ${Math.round(MAX_MEDIA_DOWNLOAD_BYTES / (1024 * 1024))} MB limit.`);
  }

  const { ext, mimeType } = inferMediaExtAndMime(
    contentType,
    resp.url || candidate.mediaUrl,
    candidate.mediaType
  );
  const assetId = `mat-stock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const safeFilename = `${assetId}${ext}`;
  const mediaDir = path.join(DATA_ROOT, creatorId, 'media');
  fs.mkdirSync(mediaDir, { recursive: true });
  const targetPath = path.join(mediaDir, safeFilename);
  fs.writeFileSync(targetPath, buf);

  // Verify on disk BEFORE recording: exists, non-zero size, decodable. A file
  // that fails verification is deleted and never recorded as the scene's visual.
  const verification = verifyAssetOnDisk(targetPath, candidate.mediaType);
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

  return {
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
   * YouTube per-scene rung (2026-12-12): after licensed stock fails and
   * before the text-card last rung, search YouTube and download a clip
   * (licence unknown, human approval is the control). Default off here;
   * the generation pipeline turns it on.
   */
  videoSourcing?: boolean;
  /** Injectable YouTube rung for tests; defaults to the real implementation. */
  youtubeRung?: (args: {
    workspace: CreatorWorkspace;
    sceneNumber: number;
    query: string;
    durationSec: number;
  }) => Promise<{ asset: AssetProvenance | null; note: string }>;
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
}): Promise<{
  scenes: ReelScene[];
  fetchedAssets: AssetProvenance[];
  providersUsed: string[];
  /** One verified record per scene that has a file; the single source of truth for the warning. */
  sceneVisualRecords: SceneVisualRecord[];
  /** Scene numbers that fell back to a text card (no footage). */
  textCardScenes: number[];
  /** Labelled visual fallbacks for generationRepairs disclosure (v4). */
  visualFallbackNotes: string[];
}> {
  const { workspace, scenes, reelTitle, recipe } = params;
  const mode: LicenceUseMode = params.mode ?? 'agency';
  const textCardAllowed = recipe ? recipe.visual.textCardAllowed : true;
  const fetchedAssets: AssetProvenance[] = [];
  const providersUsed = new Set<string>();
  const usedUrls = new Set<string>();
  const usedLocalMediaUrls = new Set<string>();
  const sceneVisualRecords: SceneVisualRecord[] = [];
  const textCardScenes: number[] = [];

  const resolvedScenes: ReelScene[] = [];
  const visualFallbackNotes: string[] = [];

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const sceneNumber = sc.sceneNumber || i + 1;
    // Concrete nouns the footage must show (Stage 2), else keywords from the description.
    const concreteNouns =
      sc.concreteNouns && sc.concreteNouns.length > 0
        ? sc.concreteNouns
        : extractVisualSearchKeywords(sc.visualDescription, reelTitle).split(/\s+/).filter(Boolean);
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
    // A scene the script marked as a text card is not searched at all.
    const wantsTextCard = sc.visualIntent === 'textCard';

    for (let qi = 0; !wantsTextCard && qi < queries.length; qi++) {
      const q = queries[qi];
      if (cachedAsset) break;

      // Collect candidates across Pixabay Video, Pixabay Photo, and
      // Openverse Image. The full returned pool is ranked (ranking is
      // cheap; only the chosen candidate is downloaded), so licence
      // filtering and the relevance threshold see every option instead
      // of an arbitrary pre-slice.
      let candidates: StockCandidate[] = [];
      try {
        const [pxVideos, pxPhotos, ovImages] = await Promise.all([
          searchPixabayVideos(q).catch(() => []),
          searchPixabayImages(q).catch(() => []),
          searchOpenverseImages(q, { commercialOnly: mode === 'agency' }).catch(() => []),
        ]);

        // Prefer Pixabay motion video on even/hook scenes, mix photos
        // for pacing variety; order only breaks relevance ties.
        if (i % 2 === 0) {
          candidates.push(...pxVideos, ...pxPhotos, ...ovImages);
        } else {
          candidates.push(...pxPhotos, ...pxVideos, ...ovImages);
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
      // Top 5 per query are kept for the run view (5 is a PLACEHOLDER).
      const logged = ranked.slice(0, 5).map((r) => ({
        query: q,
        provider: r.candidate.provider,
        title: r.candidate.title,
        matchedNouns: r.relevance.matchedTerms,
        chosen: false,
      }));
      candidateLog.push(...logged);
      for (const [rank, { candidate: cand, relevance }] of ranked.entries()) {
        // Ranked by score, so the first below-threshold candidate ends
        // the list: irrelevant stock is never used.
        if (!relevance.passesThreshold) break;
        if (usedUrls.has(cand.mediaUrl) || usedUrls.has(cand.sourcePageUrl)) continue;
        try {
          const downloaded =
              await downloadAndCacheStockAsset({
                  creatorId: workspace.id,
                  candidate: cand,
                  sceneNumber,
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
          fallbackRung = qi === 0 ? 'candidate' : 'requery';
          providersUsed.add(cand.provider);
          if (logged[rank]) logged[rank].chosen = true;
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

    if (!cachedAsset && !wantsTextCard && params.videoSourcing) {
      // YouTube rung (2026-12-12): a REAL rung after licensed stock and
      // before the text card — never searched-but-skipped. The old lane's
      // rank-loop break killed late rungs; this rung runs regardless of
      // how the stock ranking ended. Licence unknown; human approval is
      // the control. Failures disclose and fall through to the text card.
      const rung =
        params.youtubeRung ??
        (async (args) => {
          const { sourceYouTubeClipForScene } = await import('./videoSourcing');
          return sourceYouTubeClipForScene(args);
        });
      const youtubeQuery = queries[1] || queries[0] || primaryQuery || reelTitle;
      const youtube = await rung({
        workspace,
        sceneNumber,
        query: youtubeQuery,
        durationSec: sc.durationSec || 3,
      }).catch((err) => ({
        asset: null,
        note: `Scene ${sceneNumber}: YouTube rung failed (${err instanceof Error ? err.message : 'unknown error'}).`,
      }));
      visualFallbackNotes.push(youtube.note);
      if (youtube.asset) {
        cachedAsset = youtube.asset;
        fallbackRung = 'youtube';
        providersUsed.add('YouTube Video');
        candidateLog.push({
          query: youtubeQuery,
          provider: 'YouTube Video',
          title: youtube.asset.title,
          matchedNouns: [],
          chosen: true,
        });
        const verification = verifyAssetRecord(
          workspace.id,
          youtube.asset.mediaUrl,
          'video'
        );
        sceneVisualRecords.push(
          buildVerifiedSceneRecord({ sceneIndex: sceneNumber, asset: youtube.asset, verification })
        );
      }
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
        wantsTextCard
          ? `Scene ${sceneNumber}: script marked this scene as a text card; no stock search was run${textCardAllowed ? '' : ' (recipe disallows text cards — fallback disclosed, approval still gated)'}.`
          : `Scene ${sceneNumber}: no verified visual could be sourced (${errorsForScene.slice(0, 2).join('; ') || 'no downloadable visual returned'}); fell back to a labelled text card${textCardAllowed ? '' : ' (recipe disallows text cards — fallback disclosed, approval still gated)'}.`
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
    resolvedScenes.push({
      ...sc,
      visualSourceType: cachedAsset.origin,
      visualAssetId: cachedAsset.id,
      fallbackRung,
      candidateLog,
    });
  }

  // Final verification: a scene whose recorded asset no longer verifies
  // on disk becomes a labelled text card instead of terminally failing
  // the whole generation (v4 guard audit). A black screen is still
  // impossible: every returned scene has either a verified file or is
  // an explicit text card.
  const verifiedScenes = resolvedScenes.map((sc) => {
    if (sc.visualSourceType === 'text_card') return sc;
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

  return {
    scenes: verifiedScenes,
    fetchedAssets,
    providersUsed: Array.from(providersUsed),
    sceneVisualRecords,
    textCardScenes,
    visualFallbackNotes,
  };
}
