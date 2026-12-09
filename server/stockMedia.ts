import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import type { AssetProvenance, CreatorWorkspace, ReelScene } from '../src/types/studio';
import { isSafeOpenverseAudioUrl } from '../src/lib/audioProcessing';
import {
  extractVisualSearchKeywords,
  normalizeLicenceLabel,
} from '../src/lib/mediaSourcing';
import {
  lookupClipSourceByName,
  lookupMemeTemplateByName,
} from '../src/data/knowledgeBook';
import { rankCandidatesByTagOverlap } from '../src/lib/coherenceLint';
import {
  buildSceneVisualRecord,
  type AssetVerificationResult,
  type SceneVisualRecord,
} from '../src/lib/assetVerification';
import type { ReelRecipe } from '../src/lib/reelRecipe';
import { commercialAllowedForLicence } from '../src/lib/rightsAttestation';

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
    | 'YouTube Video'
    | 'Imgflip Meme'
    | 'Giphy Meme'
    | 'Instagram Video';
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
    if (!clipUrl || !isSafeOpenverseAudioUrl(clipUrl)) continue;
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
    if (!imgUrl || !isSafeOpenverseAudioUrl(imgUrl)) continue;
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

export async function searchOpenverseImages(query: string): Promise<StockCandidate[]> {
  const cleanQ = query.trim().slice(0, 90) || 'city street night';
  const url = new URL('https://api.openverse.org/v1/images/');
  url.searchParams.set('q', cleanQ);
  url.searchParams.set('page_size', '12');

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
    if (!item.url || !isSafeOpenverseAudioUrl(item.url)) continue;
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
    const files = (video.video_files ?? []).filter((f) => f.link && isSafeOpenverseAudioUrl(f.link));
    if (files.length === 0) continue;
    // Prefer an HD-ish file, not the largest original.
    const chosen =
      files.find((f) => (f.width ?? 0) >= 720 && (f.width ?? 0) <= 1920) ?? files[0];
    items.push({
      id: `pxl-${video.id ?? items.length}`,
      title: `Pexels Video — ${cleanQ}`,
      mediaUrl: chosen.link as string,
      sourcePageUrl: video.url || 'https://www.pexels.com/videos/',
      creatorCredit: (video.user?.name || 'Pexels Contributor').trim(),
      provider: 'Pexels Video',
      mediaType: 'video',
      licence: 'Pexels License (Free Commercial Use)',
      tags: cleanQ.split(/\s+/).slice(0, 5),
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
}): Promise<AssetProvenance> {
  const { creatorId, candidate, sceneNumber } = params;
  if (!isSafeOpenverseAudioUrl(candidate.mediaUrl)) {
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
  if (resp.url && !isSafeOpenverseAudioUrl(resp.url)) {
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
    origin: 'licensed_stock',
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
 * YouTube (video via yt-dlp), or meme templates (Imgflip/Giphy), or kept
 * from verified creator-uploaded media. Fails loudly if ANY scene lacks a valid visual.
 */
export async function sourceRealVisualsForScenes(params: {
  workspace: CreatorWorkspace;
  scenes: ReelScene[];
  reelTitle: string;
  /** The run's Reel Recipe. Its visual.textCardAllowed decides the last fallback rung. */
  recipe?: ReelRecipe | null;
}): Promise<{
  scenes: ReelScene[];
  fetchedAssets: AssetProvenance[];
  providersUsed: string[];
  /** One verified record per scene that has a file; the single source of truth for the warning. */
  sceneVisualRecords: SceneVisualRecord[];
  /** Scene numbers that fell back to a text card (no footage). */
  textCardScenes: number[];
}> {
  const { workspace, scenes, reelTitle, recipe } = params;
  const textCardAllowed = recipe ? recipe.visual.textCardAllowed : true;
  const fetchedAssets: AssetProvenance[] = [];
  const providersUsed = new Set<string>();
  const usedUrls = new Set<string>();
  const usedLocalMediaUrls = new Set<string>();
  const sceneVisualRecords: SceneVisualRecord[] = [];
  const textCardScenes: number[] = [];

  const resolvedScenes: ReelScene[] = [];
  const sceneErrors: string[] = [];

  // Video sourcing (Round 17) is loaded lazily: server/videoSourcing imports
  // this module for StockCandidate/verifyAssetOnDisk, so a static import
  // here would be a cycle. The dynamic import is cached after first load.
  const videoSourcing = await import('./videoSourcing');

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

    const primaryQuery = extractVisualSearchKeywords(sc.visualDescription, reelTitle);
    const titleQuery = extractVisualSearchKeywords(reelTitle, sc.onScreenCaption);
    const kbMemeMatch =
      lookupMemeTemplateByName(sc.visualDescription) ?? lookupMemeTemplateByName(reelTitle);
    const kbClipMatch =
      lookupClipSourceByName(sc.visualDescription) ?? lookupClipSourceByName(sc.soundCue);
    const queries = Array.from(
      new Set(
        [
          concreteNouns.join(' '),
          primaryQuery,
          kbMemeMatch?.searchKeywords ?? '',
          kbClipMatch?.searchKeywords ?? '',
          titleQuery,
        ].filter(Boolean)
      )
    );

    let cachedAsset: AssetProvenance | null = null;
    let fallbackRung: 'candidate' | 'requery' = 'candidate';
    const errorsForScene: string[] = [];
    const candidateLog: NonNullable<ReelScene['candidateLog']> = [];
    // A scene the script marked as a text card is not searched at all.
    const wantsTextCard = textCardAllowed && sc.visualIntent === 'textCard';

    for (let qi = 0; !wantsTextCard && qi < queries.length; qi++) {
      const q = queries[qi];
      if (cachedAsset) break;

      // Collect candidates across Pixabay Video, Pixabay Photo, and Openverse Image,
      // then (Round 17) YouTube videos and meme templates as later rungs.
      let candidates: StockCandidate[] = [];
      try {
        const [pxVideos, pxPhotos, ovImages, ytVideos, memeCandidates] = await Promise.all([
          searchPixabayVideos(q).catch(() => []),
          searchPixabayImages(q).catch(() => []),
          searchOpenverseImages(q).catch(() => []),
          videoSourcing.searchYouTubeVideos(q).catch(() => []),
          videoSourcing.searchMemeTemplates(q, kbMemeMatch ?? undefined).catch(() => []),
        ]);

        // Prefer Pixabay motion video on odd/hook scenes, mix photos for pacing variety
        if (i % 2 === 0) {
          candidates.push(...pxVideos.slice(0, 3), ...pxPhotos.slice(0, 3), ...ovImages.slice(0, 4));
        } else {
          candidates.push(...pxPhotos.slice(0, 3), ...pxVideos.slice(0, 3), ...ovImages.slice(0, 4));
        }
        // YouTube video clips, then meme templates — after the stock rungs.
        candidates.push(...ytVideos.slice(0, 3), ...memeCandidates.slice(0, 3));
      } catch (err) {
        errorsForScene.push(err instanceof Error ? err.message : 'search error');
      }

      // Rank cheaply first: overlap between the scene's concrete nouns and each
      // hit's tags. Only the chosen one is downloaded (and then verified on disk).
      const ranked = rankCandidatesByTagOverlap(candidates, concreteNouns);
      // Top 5 per query are kept for the run view (5 is a PLACEHOLDER).
      const logged = ranked.slice(0, 5).map((r) => ({
        query: q,
        provider: r.candidate.provider,
        title: r.candidate.title,
        matchedNouns: r.matchedNouns,
        chosen: false,
      }));
      candidateLog.push(...logged);
      for (const [rank, { candidate: cand, overlapCount }] of ranked.entries()) {
        // Ranked by overlap, so the first zero ends the list: irrelevant stock is never used.
        if (overlapCount === 0) break;
        if (usedUrls.has(cand.mediaUrl) || usedUrls.has(cand.sourcePageUrl)) continue;
        try {
          // YouTube candidates are watch URLs, not direct files, so they are
          // downloaded with yt-dlp (graceful degradation inside: a missing
          // binary or failed download throws here and is recorded below,
          // exactly like a Pixabay/Openverse download failure). Every other
          // provider downloads through the shared fetch-and-cache path.
          if (cand.provider === 'YouTube Video') {
            // Generation has no rights-attestation context; downloading other
            // people's YouTube clips here is gated off. Attested lanes are the
            // agency/own/CC/excerpt paths with an explicit attestation record.
            errorsForScene.push('YouTube Video: skipped — rights attestation required for third-party footage');
            continue;
          }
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

    if (!cachedAsset) {
      // Fallback ladder, last rung: a text card. The caption itself becomes kinetic
      // typography on a plain background in the recipe's caption style — an honest
      // result, not irrelevant stock. Text-card scenes skip the loud-fail below.
      if (textCardAllowed) {
        textCardScenes.push(sceneNumber);
        resolvedScenes.push({
          ...sc,
          visualSourceType: 'text_card',
          visualAssetId: undefined,
          fallbackRung: 'text_card',
          candidateLog,
        });
        continue;
      }
      sceneErrors.push(
        `Scene ${sceneNumber} ("${primaryQuery}"): ${
          errorsForScene.slice(0, 3).join('; ') ||
          'No downloadable visual returned by Pixabay, Openverse, YouTube, or meme sources'
        }`
      );
      continue;
    }

    workspace.materials.unshift(cachedAsset);
    fetchedAssets.push(cachedAsset);
    resolvedScenes.push({
      ...sc,
      visualSourceType: 'licensed_stock',
      visualAssetId: cachedAsset.id,
      fallbackRung,
      candidateLog,
    });
  }

  // Final hard verification: NEVER return scenes without verified local visuals,
  // except text-card scenes (which have no file by design).
  if (sceneErrors.length > 0 || resolvedScenes.length !== scenes.length) {
    throw new Error(
      `Could not fetch real visuals for all scenes (black screen prevented). ${sceneErrors.join(' | ')}`
    );
  }

  for (const sc of resolvedScenes) {
    if (sc.visualSourceType === 'text_card') continue;
    const asset = workspace.materials.find((m) => m.id === sc.visualAssetId);
    if (!asset) {
      throw new Error(
        `Visual asset verification failed on Scene ${sc.sceneNumber}: no recorded asset.`
      );
    }
    const verification = verifyAssetRecord(
      workspace.id,
      asset.mediaUrl,
      asset.mediaKind === 'image' ? 'image' : 'video'
    );
    if (!verification.ok) {
      throw new Error(
        `Visual asset verification failed on Scene ${sc.sceneNumber}: file ${verification.reason} on disk.`
      );
    }
  }

  return {
    scenes: resolvedScenes,
    fetchedAssets,
    providersUsed: Array.from(providersUsed),
    sceneVisualRecords,
    textCardScenes,
  };
}
