/**
 * Video sourcing — pure helpers (Round 17).
 *
 * Pulls VIDEO clips (not just images) into ProofCut's reel pipeline from
 * YouTube, Instagram (pasted URL only — there is no public Instagram search
 * API), and meme templates (Imgflip, plus Giphy when a key is set).
 *
 * This module is deliberately free of Node APIs so it stays safe to import
 * from the Vite client bundle and from bun tests. All network access goes
 * through an injected `fetchImpl` (defaults to global fetch), and the
 * yt-dlp subprocess lives in `server/videoSourcing.ts`, never here.
 *
 * Licence rule (Naman, 7 Dec 2026): record source and licence, NEVER block
 * or reject on licence grounds. Anything without a stated licence is
 * recorded as "licence unknown".
 */
import { normalizeLicenceLabel } from './mediaSourcing';

/** Same 25 MB per-asset cap as server/stockMedia.ts (MAX_MEDIA_DOWNLOAD_BYTES). */
export const MAX_VIDEO_SOURCE_BYTES = 25 * 1024 * 1024;

/** yt-dlp subprocess wall-clock cap per download. */
export const YT_DLP_TIMEOUT_MS = 90_000;

export interface YouTubeVideoCandidate {
  videoId: string;
  title: string;
  channelTitle: string;
  channelId?: string;
  thumbnailUrl: string;
  watchUrl: string;
  publishedAt?: string;
  /** Seconds, when the contentDetails lookup answered. */
  durationSec?: number;
  durationIso?: string;
}

export interface ImgflipTemplate {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
  boxCount: number;
}

export interface GiphyGifCandidate {
  id: string;
  title: string;
  /** Direct mp4 rendition — Giphy GIFs are served as mp4 video. */
  mp4Url: string;
  pageUrl: string;
  username?: string;
}

// ── YouTube Data API v3 ────────────────────────────────────────────────────

export function buildYouTubeSearchUrl(
  query: string,
  apiKey: string,
  maxResults = 5
): string {
  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('maxResults', String(Math.max(1, Math.min(10, maxResults))));
  url.searchParams.set('q', query.trim().slice(0, 90) || 'city night');
  url.searchParams.set('key', apiKey);
  return url.toString();
}

export function buildYouTubeDetailsUrl(videoIds: string[], apiKey: string): string {
  const url = new URL('https://www.googleapis.com/youtube/v3/videos');
  url.searchParams.set('part', 'contentDetails');
  url.searchParams.set('id', videoIds.join(','));
  url.searchParams.set('key', apiKey);
  return url.toString();
}

/** Parses an ISO 8601 duration (PT1M30S, PT45S, PT2H3M4S) into seconds. */
export function parseIso8601Duration(raw: unknown): number | null {
  if (typeof raw !== 'string') return null;
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(raw.trim());
  if (!m) return null;
  const h = Number(m[1] ?? 0);
  const min = Number(m[2] ?? 0);
  const s = Number(m[3] ?? 0);
  if (m[1] === undefined && m[2] === undefined && m[3] === undefined) return null;
  return h * 3600 + min * 60 + s;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/**
 * Parses a youtube/v3/search response into candidates. Items without a
 * videoId are skipped; nothing throws on malformed shapes.
 */
export function parseYouTubeSearchResponse(data: unknown): YouTubeVideoCandidate[] {
  const root = asRecord(data);
  const items = Array.isArray(root?.items) ? root.items : [];
  const out: YouTubeVideoCandidate[] = [];
  for (const raw of items) {
    const item = asRecord(raw);
    const id = asRecord(item?.id);
    const videoId = asString(id?.videoId);
    if (!videoId) continue;
    const snippet = asRecord(item?.snippet) ?? {};
    const thumbnails = asRecord(snippet.thumbnails) ?? {};
    const thumb =
      asRecord(thumbnails.high) ??
      asRecord(thumbnails.medium) ??
      asRecord(thumbnails.default) ??
      {};
    const title = asString(snippet.title).trim() || 'YouTube video (untitled)';
    out.push({
      videoId,
      title: title.slice(0, 110),
      channelTitle: asString(snippet.channelTitle).trim() || 'Unknown channel',
      channelId: asString(snippet.channelId) || undefined,
      thumbnailUrl: asString(thumb.url),
      watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
      publishedAt: asString(snippet.publishedAt) || undefined,
    });
  }
  return out;
}

/** Parses a youtube/v3/videos contentDetails response into videoId → duration. */
export function parseYouTubeDurations(
  data: unknown
): Map<string, { durationSec: number; durationIso: string }> {
  const root = asRecord(data);
  const items = Array.isArray(root?.items) ? root.items : [];
  const out = new Map<string, { durationSec: number; durationIso: string }>();
  for (const raw of items) {
    const item = asRecord(raw);
    const videoId = asString(item?.id);
    const details = asRecord(item?.contentDetails);
    const iso = asString(details?.duration);
    const seconds = parseIso8601Duration(iso);
    if (!videoId || seconds === null) continue;
    out.set(videoId, { durationSec: seconds, durationIso: iso });
  }
  return out;
}

export interface YouTubeSearchOptions {
  /** Null/empty means "no key configured" — returns [] without calling fetch. */
  apiKey?: string | null;
  fetchImpl?: typeof fetch;
  maxResults?: number;
}

/**
 * Searches YouTube for video candidates. Returns [] gracefully when there is
 * no API key, the network fails, or the API answers with an error — the
 * caller falls through to the next source rung instead of failing the scene.
 * Durations are best-effort: a failed contentDetails call leaves them unset.
 */
export async function searchYouTubeVideos(
  query: string,
  options: YouTubeSearchOptions = {}
): Promise<YouTubeVideoCandidate[]> {
  const apiKey = options.apiKey?.trim() ?? '';
  if (!apiKey) return [];
  const fetchImpl = options.fetchImpl ?? fetch;
  const maxResults = options.maxResults ?? 5;
  try {
    const resp = await fetchImpl(buildYouTubeSearchUrl(query, apiKey, maxResults), {
      headers: { 'User-Agent': 'creator-studio-local/1.0' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) return [];
    const candidates = parseYouTubeSearchResponse(await resp.json());
    if (candidates.length === 0) return [];
    try {
      const detailsResp = await fetchImpl(
        buildYouTubeDetailsUrl(
          candidates.map((c) => c.videoId),
          apiKey
        ),
        {
          headers: { 'User-Agent': 'creator-studio-local/1.0' },
          signal: AbortSignal.timeout(10_000),
        }
      );
      if (detailsResp.ok) {
        const durations = parseYouTubeDurations(await detailsResp.json());
        for (const c of candidates) {
          const d = durations.get(c.videoId);
          if (d) {
            c.durationSec = d.durationSec;
            c.durationIso = d.durationIso;
          }
        }
      }
    } catch {
      // Durations are best-effort; a failed lookup must not drop the videos.
    }
    return candidates;
  } catch {
    return [];
  }
}

// ── Instagram (pasted URL only) ────────────────────────────────────────────

/** True for instagram.com reel / post / reels / tv URLs with a shortcode. */
export function isInstagramUrl(value: string): boolean {
  const url = value.trim();
  return /^(https?:\/\/)?(www\.)?instagram\.com\/(p|reel|reels|tv)\/[A-Za-z0-9_-]+\/?(\?.*)?$/i.test(
    url
  );
}

/** The shortcode of an Instagram reel/post URL, or null. */
export function extractInstagramShortcode(url: string): string | null {
  const m = /instagram\.com\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i.exec(url.trim());
  return m ? m[1] : null;
}

/** Same watch-URL shape check as server/videoLearning's isYouTubeUrl. */
export function isYouTubeWatchUrl(value: string): boolean {
  const url = value.trim();
  return /^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/watch\?|youtu\.be\/)/i.test(url);
}

// ── yt-dlp ────────────────────────────────────────────────────────────────

/**
 * Builds the yt-dlp argument list for downloading one video to `outputPath`.
 * No shell is ever involved — the caller passes this array to execFile.
 *
 * Format choice: the smallest mp4 rendition that is still 720p or better
 * (exact 720p mp4 first, then any >=720p mp4, then any mp4, then best).
 * `--max-filesize` enforces the 25 MB cap: yt-dlp refuses a rendition over
 * the cap instead of downloading it, and the caller records the failure and
 * falls through to the next source.
 */
export function buildYtDlpArgs(
  url: string,
  outputPath: string,
  maxBytes: number = MAX_VIDEO_SOURCE_BYTES
): string[] {
  const maxMb = Math.max(1, Math.round(maxBytes / (1024 * 1024)));
  return [
    '-f',
    'bv*[height=720][ext=mp4]+ba[ext=m4a]/bv*[height>=720][ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b',
    '--max-filesize',
    `${maxMb}M`,
    '--no-playlist',
    '--no-warnings',
    '--no-progress',
    '--retries',
    '1',
    '-o',
    outputPath,
    url,
  ];
}

// ── Imgflip memes (free, no key) ───────────────────────────────────────────

/**
 * Parses the Imgflip get_memes response (https://api.imgflip.com/get_memes)
 * into templates. Malformed shapes return [] — never throw.
 */
export function parseImgflipMemesResponse(data: unknown): ImgflipTemplate[] {
  const root = asRecord(data);
  if (root?.success !== true) return [];
  const inner = asRecord(root.data);
  const memes = Array.isArray(inner?.memes) ? inner.memes : [];
  const out: ImgflipTemplate[] = [];
  for (const raw of memes) {
    const m = asRecord(raw);
    if (!m) continue;
    const id = asString(m.id);
    const name = asString(m.name).trim();
    const url = asString(m.url);
    if (!id || !name || !url) continue;
    out.push({
      id,
      name,
      url,
      width: typeof m.width === 'number' ? m.width : 0,
      height: typeof m.height === 'number' ? m.height : 0,
      boxCount: typeof m.box_count === 'number' ? m.box_count : 0,
    });
  }
  return out;
}

/** Fetches the current Imgflip popular-template list. [] on any failure. */
export async function fetchImgflipMemes(
  fetchImpl: typeof fetch = fetch
): Promise<ImgflipTemplate[]> {
  try {
    const resp = await fetchImpl('https://api.imgflip.com/get_memes', {
      headers: { 'User-Agent': 'creator-studio-local/1.0' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) return [];
    return parseImgflipMemesResponse(await resp.json());
  } catch {
    return [];
  }
}

function normalizeMemeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Finds the Imgflip template that matches a Knowledge Book meme template by
 * name or alias. A match is a shared word run: the template name contains
 * the meme name (or an alias), or the meme name contains the template name.
 * Returns undefined when nothing matches — the caller then falls back to
 * query-ranked templates instead of guessing.
 */
export function findImgflipTemplateForMeme(
  templates: ImgflipTemplate[],
  memeName: string,
  aliases: string[] = []
): ImgflipTemplate | undefined {
  // The entry NAME is tried first, then aliases in the order given: the
  // name is the primary subject ("Anupama x Avengers"), while an alias can
  // be slang that matches a different real template ("aura farming meme"
  // would otherwise match the "Aura Farming" template before the Anupama
  // one is ever tried).
  const needles = [memeName, ...aliases].map((n) => normalizeMemeText(n)).filter(Boolean);
  for (const needle of needles) {
    for (const t of templates) {
      const hay = normalizeMemeText(t.name);
      if (!hay || !needle) continue;
      if (hay.includes(needle) || needle.includes(hay)) return t;
    }
  }
  return undefined;
}

/** Ranks Imgflip templates by word overlap with the scene query. */
export function rankImgflipTemplatesForQuery(
  templates: ImgflipTemplate[],
  query: string
): ImgflipTemplate[] {
  const words = new Set(normalizeMemeText(query).split(' ').filter(Boolean));
  if (words.size === 0) return [...templates];
  const scored = templates.map((t, index) => {
    const nameWords = new Set(normalizeMemeText(t.name).split(' ').filter(Boolean));
    let overlap = 0;
    for (const w of words) if (nameWords.has(w)) overlap++;
    return { template: t, overlap, index };
  });
  scored.sort((a, b) => b.overlap - a.overlap || a.index - b.index);
  return scored.map((s) => s.template);
}

// ── Giphy (key-gated) ──────────────────────────────────────────────────────

/**
 * Parses a Giphy search response into mp4 gif candidates. Giphy GIFs are
 * served as mp4 video, so the candidate media is video, not a still image.
 * Items without an mp4 rendition are skipped.
 */
export function parseGiphySearchResponse(data: unknown): GiphyGifCandidate[] {
  const root = asRecord(data);
  const items = Array.isArray(root?.data) ? root.data : [];
  const out: GiphyGifCandidate[] = [];
  for (const raw of items) {
    const item = asRecord(raw);
    const id = asString(item?.id);
    const images = asRecord(item?.images);
    const originalMp4 = asRecord(images?.original_mp4);
    const downsizedMp4 = asRecord(images?.downsized);
    const mp4Url = asString(originalMp4?.mp4) || asString(downsizedMp4?.mp4);
    if (!id || !mp4Url) continue;
    out.push({
      id,
      title: asString(item?.title).trim().slice(0, 110) || 'Giphy meme (untitled)',
      mp4Url,
      pageUrl: asString(item?.url) || `https://giphy.com/gifs/${id}`,
      username: asString(item?.username) || undefined,
    });
  }
  return out;
}

export interface GiphySearchOptions {
  apiKey?: string | null;
  fetchImpl?: typeof fetch;
  limit?: number;
}

/**
 * Searches Giphy for motion memes. Returns [] silently when no key is set
 * (Giphy is optional) and on any failure — never throws.
 */
export async function searchGiphyMemes(
  query: string,
  options: GiphySearchOptions = {}
): Promise<GiphyGifCandidate[]> {
  const apiKey = options.apiKey?.trim() ?? '';
  if (!apiKey) return [];
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const url = new URL('https://api.giphy.com/v1/gifs/search');
    url.searchParams.set('api_key', apiKey);
    url.searchParams.set('q', query.trim().slice(0, 90) || 'funny');
    url.searchParams.set('limit', String(options.limit ?? 5));
    url.searchParams.set('rating', 'pg');
    const resp = await fetchImpl(url.toString(), {
      headers: { 'User-Agent': 'creator-studio-local/1.0' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) return [];
    return parseGiphySearchResponse(await resp.json());
  } catch {
    return [];
  }
}

// ── Licence ───────────────────────────────────────────────────────────────

/**
 * Licence label for a video-sourced asset. Anything without a stated
 * licence is "licence unknown" — recorded, never a reason to block.
 */
export function videoSourceLicence(raw?: string | null): string {
  return normalizeLicenceLabel(raw ?? null);
}
