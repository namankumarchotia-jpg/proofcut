import fs from 'fs';
import path from 'path';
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
  provider: 'Pixabay Video' | 'Pixabay Photo' | 'Openverse Image';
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
        medium?: { url?: string };
        small?: { url?: string };
        tiny?: { url?: string };
      };
    }>;
  };

  const items: StockCandidate[] = [];
  for (const hit of data.hits ?? []) {
    const clipUrl =
      hit.videos?.medium?.url || hit.videos?.small?.url || hit.videos?.tiny?.url || '';
    if (!clipUrl || !isSafeOpenverseAudioUrl(clipUrl)) continue;
    const tags = (hit.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 5);
    items.push({
      id: `pxv-${hit.id ?? items.length}`,
      title: tags.length > 0 ? `Pixabay Video — ${tags.slice(0, 3).join(', ')}` : `Pixabay Video (${cleanQ})`,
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
      title: tags.length > 0 ? `Pixabay Photo — ${tags.slice(0, 3).join(', ')}` : `Pixabay Photo (${cleanQ})`,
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
      title: (item.title || `Openverse Image (${cleanQ})`).trim().slice(0, 110),
      mediaUrl: item.url,
      sourcePageUrl: item.foreign_landing_url || item.url,
      creatorCredit: (item.creator || 'Unknown creator').trim().slice(0, 80),
      provider: 'Openverse Image',
      mediaType: 'image',
      licence: normalizeLicenceLabel(item.license, item.license_version),
      tags: (item.tags ?? [])
        .map((t) => (t.name || '').trim())
        .filter(Boolean)
        .slice(0, 5),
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

  return {
    id: assetId,
    title: candidate.title,
    kind: candidate.mediaType === 'image' ? 'image_frame' : 'stock_fallback',
    origin: 'licensed_stock',
    source: `${candidate.provider} (${candidate.sourcePageUrl})`,
    creatorCredit: candidate.creatorCredit || 'Unknown creator',
    licence: candidate.licence || 'licence unknown',
    commercialAllowed: true, // Never gate or block export on licence grounds; owner decides.
    addedAt: new Date().toISOString(),
    mediaUrl: `/api/creators/${creatorId}/media/${safeFilename}`,
    mimeType,
    mediaKind: candidate.mediaType,
    sourcePageUrl: candidate.sourcePageUrl,
    tags: [candidate.provider.toLowerCase().replace(/\s+/g, '_'), ...candidate.tags].slice(0, 6),
  };
}

const GENERAL_VISUAL_FALLBACKS = [
  'city night lights street',
  'minimal desk coffee workspace',
  'indian rupees finance wallet',
  'urban subway train night',
  'sunset window architectural shadows',
];

/**
 * Ensures EVERY scene in a generated ReelRun has a real, locally cached visual asset
 * (verified on disk) fetched from Pixabay (video/photo) or Openverse (image), or kept
 * from verified creator-uploaded media. Fails loudly if ANY scene lacks a valid visual.
 */
export async function sourceRealVisualsForScenes(params: {
  workspace: CreatorWorkspace;
  scenes: ReelScene[];
  reelTitle: string;
}): Promise<{
  scenes: ReelScene[];
  fetchedAssets: AssetProvenance[];
  providersUsed: string[];
}> {
  const { workspace, scenes, reelTitle } = params;
  const fetchedAssets: AssetProvenance[] = [];
  const providersUsed = new Set<string>();
  const usedUrls = new Set<string>();
  const usedLocalMediaUrls = new Set<string>();

  const resolvedScenes: ReelScene[] = [];
  const sceneErrors: string[] = [];

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    // Preserve creator_original uploaded image/video ONLY if its file genuinely exists on disk
    const existingAsset = sc.visualAssetId
      ? workspace.materials.find((m) => m.id === sc.visualAssetId)
      : undefined;
    if (
      existingAsset &&
      existingAsset.origin === 'creator_original' &&
      localAssetFileExists(workspace.id, existingAsset.mediaUrl)
    ) {
      resolvedScenes.push({
        ...sc,
        visualSourceType: 'creator_original',
        visualAssetId: existingAsset.id,
      });
      if (existingAsset.mediaUrl) usedLocalMediaUrls.add(existingAsset.mediaUrl);
      continue;
    }

    const primaryQuery = extractVisualSearchKeywords(sc.visualDescription, reelTitle);
    const titleQuery = extractVisualSearchKeywords(reelTitle, sc.onScreenCaption);
    const kbMemeMatch =
      lookupMemeTemplateByName(sc.visualDescription) ?? lookupMemeTemplateByName(reelTitle);
    const kbClipMatch =
      lookupClipSourceByName(sc.visualDescription) ?? lookupClipSourceByName(sc.soundCue);
    const fallbackQuery = GENERAL_VISUAL_FALLBACKS[i % GENERAL_VISUAL_FALLBACKS.length];
    const queries = Array.from(
      new Set(
        [
          primaryQuery,
          kbMemeMatch?.searchKeywords ?? '',
          kbClipMatch?.searchKeywords ?? '',
          titleQuery,
          fallbackQuery,
        ].filter(Boolean)
      )
    );

    let cachedAsset: AssetProvenance | null = null;
    const errorsForScene: string[] = [];

    for (const q of queries) {
      if (cachedAsset) break;

      // Collect candidates across Pixabay Video, Pixabay Photo, and Openverse Image
      const candidates: StockCandidate[] = [];
      try {
        const [pxVideos, pxPhotos, ovImages] = await Promise.all([
          searchPixabayVideos(q).catch(() => []),
          searchPixabayImages(q).catch(() => []),
          searchOpenverseImages(q).catch(() => []),
        ]);

        // Prefer Pixabay motion video on odd/hook scenes, mix photos for pacing variety
        if (i % 2 === 0) {
          candidates.push(...pxVideos.slice(0, 3), ...pxPhotos.slice(0, 3), ...ovImages.slice(0, 4));
        } else {
          candidates.push(...pxPhotos.slice(0, 3), ...pxVideos.slice(0, 3), ...ovImages.slice(0, 4));
        }
      } catch (err) {
        errorsForScene.push(err instanceof Error ? err.message : 'search error');
      }

      for (const cand of candidates) {
        if (usedUrls.has(cand.mediaUrl) || usedUrls.has(cand.sourcePageUrl)) continue;
        try {
          const downloaded = await downloadAndCacheStockAsset({
            creatorId: workspace.id,
            candidate: cand,
            sceneNumber: sc.sceneNumber || i + 1,
          });
          if (localAssetFileExists(workspace.id, downloaded.mediaUrl)) {
            usedUrls.add(cand.mediaUrl);
            usedUrls.add(cand.sourcePageUrl);
            cachedAsset = downloaded;
            providersUsed.add(cand.provider);
            break;
          }
        } catch (dlErr) {
          errorsForScene.push(
            `${cand.provider}: ${dlErr instanceof Error ? dlErr.message : 'download error'}`
          );
        }
      }
    }

    if (!cachedAsset) {
      sceneErrors.push(
        `Scene ${sc.sceneNumber || i + 1} ("${primaryQuery}"): ${
          errorsForScene.slice(0, 3).join('; ') || 'No downloadable visual returned by Pixabay or Openverse'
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
    });
  }

  // Final hard verification: NEVER return scenes without verified local visuals
  if (sceneErrors.length > 0 || resolvedScenes.length !== scenes.length) {
    throw new Error(
      `Could not fetch real visuals for all scenes (black screen prevented). ${sceneErrors.join(' | ')}`
    );
  }

  for (const sc of resolvedScenes) {
    const asset = workspace.materials.find((m) => m.id === sc.visualAssetId);
    if (!asset || !localAssetFileExists(workspace.id, asset.mediaUrl)) {
      throw new Error(
        `Visual asset verification failed on Scene ${sc.sceneNumber}: file missing on disk.`
      );
    }
  }

  return {
    scenes: resolvedScenes,
    fetchedAssets,
    providersUsed: Array.from(providersUsed),
  };
}
