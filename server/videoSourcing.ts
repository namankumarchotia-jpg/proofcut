/**
 * Video sourcing — server side (Round 17).
 *
 * Pulls VIDEO clips (not just images) into the reel pipeline from YouTube,
 * Instagram (pasted URL only), and meme templates (Imgflip + Giphy).
 *
 * Sources and their honest limits:
 * - YouTube: searched via YouTube Data API v3 (YOUTUBE_API_KEY, resolved
 *   exactly like the provider probe in server/providers.ts). The clip itself
 *   is downloaded with yt-dlp. yt-dlp may not exist in the AI Studio server
 *   environment, so every download degrades gracefully: a missing binary or
 *   a failed download never throws the whole scene — the caller records the
 *   failure and falls through to the next source rung.
 * - Instagram: there is NO public Instagram search API and the app's
 *   Instagram token is invalid, so Instagram is never searched. Only a
 *   pasted reel/post URL is downloaded, via the same yt-dlp path.
 * - Memes: Imgflip's free get_memes list (no key) for template images, plus
 *   Giphy search ONLY when GIPHY_API_KEY is set, otherwise skipped silently.
 *
 * Licence rule (Round 2 hardening): YouTube/Instagram download lanes require
 * a rights attestation (own / client-authorized / Creative Commons /
 * attested excerpt). Credit is attribution, not permission. Licence-unknown
 * assets are never commercial-allowed.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolveYouTubeApiKey } from './multiLlm';
import {
  verifyAssetOnDisk,
  type StockCandidate,
} from './stockMedia';
import {
  buildYtDlpArgs,
  extractInstagramShortcode,
  fetchImgflipMemes,
  findImgflipTemplateForMeme,
  isInstagramUrl,
  isYouTubeWatchUrl,
  MAX_VIDEO_SOURCE_BYTES,
  rankImgflipTemplatesForQuery,
  searchGiphyMemes,
  searchYouTubeVideos as searchYouTubeVideosViaApi,
  videoSourceLicence,
  YT_DLP_TIMEOUT_MS,
  type ImgflipTemplate,
  type YouTubeVideoCandidate,
} from '../src/lib/videoSourcing';
import { lookupMemeTemplateByName } from '../src/data/knowledgeBook';
import type { AssetProvenance } from '../src/types/studio';
import { validateRightsAttestation, attestationSummary, type RightsAttestation } from '../src/lib/rightsAttestation';

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
const IMGFLIP_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const execFileAsync = promisify(execFile);

/** Default yt-dlp runner: execFile with no shell, so URLs can never inject. */
export type YtDlpRunner = (
  file: string,
  args: string[],
  options: { timeout: number }
) => Promise<{ stdout: string; stderr: string }>;

const defaultYtDlpRunner: YtDlpRunner = (file, args, options) =>
  execFileAsync(file, args, {
    timeout: options.timeout,
    maxBuffer: 2 * 1024 * 1024,
  }) as Promise<{ stdout: string; stderr: string }>;

export type YtDlpResult =
  | { ok: true; filePath: string }
  | {
      ok: false;
      reason: 'ytdlp_missing' | 'download_failed' | 'too_large' | 'timeout';
      detail: string;
    };

/**
 * Downloads one video URL with yt-dlp. Never throws for a missing binary or
 * a failed download — the result says why, and the caller falls through.
 * The `runner` parameter exists so tests can simulate a missing binary
 * without a real download; production always uses the default runner.
 */
export async function downloadVideoWithYtDlp(
  url: string,
  outputPath: string,
  options: {
    timeoutMs?: number;
    runner?: YtDlpRunner;
    maxBytes?: number;
  } = {}
): Promise<YtDlpResult> {
  const runner = options.runner ?? defaultYtDlpRunner;
  const timeoutMs = options.timeoutMs ?? YT_DLP_TIMEOUT_MS;
  const args = buildYtDlpArgs(url, outputPath, options.maxBytes ?? MAX_VIDEO_SOURCE_BYTES);
  try {
    await runner('yt-dlp', args, { timeout: timeoutMs });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    const killed = (err as { killed?: boolean })?.killed === true;
    const combined = `${(err as Error)?.message ?? ''} ${(err as { stdout?: string })?.stdout ?? ''} ${(err as { stderr?: string })?.stderr ?? ''}`;
    if (code === 'ENOENT') {
      return {
        ok: false,
        reason: 'ytdlp_missing',
        detail:
          'yt-dlp is not installed in this environment, so the video could not be downloaded here.',
      };
    }
    if (killed || code === 'ETIMEDOUT') {
      return {
        ok: false,
        reason: 'timeout',
        detail: `yt-dlp download timed out after ${Math.round(timeoutMs / 1000)}s.`,
      };
    }
    if (/max-filesize|file is larger than/i.test(combined)) {
      return {
        ok: false,
        reason: 'too_large',
        detail: `Video exceeds the ${Math.round(MAX_VIDEO_SOURCE_BYTES / (1024 * 1024))} MB download cap.`,
      };
    }
    return {
      ok: false,
      reason: 'download_failed',
      detail: `yt-dlp failed: ${(err as Error)?.message ?? 'unknown error'}`.slice(0, 240),
    };
  }
  try {
    const stat = fs.statSync(outputPath);
    if (!stat.isFile() || stat.size <= 0) {
      return { ok: false, reason: 'download_failed', detail: 'yt-dlp finished but left no file.' };
    }
  } catch {
    return { ok: false, reason: 'download_failed', detail: 'yt-dlp finished but left no file.' };
  }
  return { ok: true, filePath: outputPath };
}

// ── YouTube search ────────────────────────────────────────────────────────

function titleWords(title: string): string[] {
  return Array.from(
    new Set(
      title
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2)
    )
  ).slice(0, 5);
}

function youTubeCandidateToStock(c: YouTubeVideoCandidate): StockCandidate {
  return {
    id: `ytv-${c.videoId}`,
    title: c.title,
    mediaUrl: c.watchUrl,
    sourcePageUrl: c.watchUrl,
    creatorCredit: c.channelTitle,
    provider: 'YouTube Video',
    mediaType: 'video',
    licence: videoSourceLicence(),
    tags: titleWords(c.title),
  };
}

/**
 * Searches YouTube for a scene query. Returns [] when no key is configured
 * or the API fails — the caller falls through to the next rung.
 */
export async function searchYouTubeVideos(
  query: string,
  maxResults = 5
): Promise<StockCandidate[]> {
  const apiKey = resolveYouTubeApiKey();
  if (!apiKey) return [];
  const found = await searchYouTubeVideosViaApi(query, {
    apiKey,
    maxResults,
  });
  return found.map(youTubeCandidateToStock);
}

// ── Meme templates ────────────────────────────────────────────────────────

let imgflipCache: { at: number; items: ImgflipTemplate[] } | null = null;

async function getImgflipTemplates(): Promise<ImgflipTemplate[]> {
  if (imgflipCache && Date.now() - imgflipCache.at < IMGFLIP_CACHE_TTL_MS) {
    return imgflipCache.items;
  }
  const items = await fetchImgflipMemes();
  imgflipCache = { at: Date.now(), items };
  return items;
}

function imgflipToStock(t: ImgflipTemplate): StockCandidate {
  return {
    id: `img-${t.id}`,
    title: `Meme — ${t.name}`,
    mediaUrl: t.url,
    sourcePageUrl: `https://imgflip.com/memetemplate/${t.id}`,
    creatorCredit: 'Imgflip',
    provider: 'Imgflip Meme',
    mediaType: 'image',
    licence: videoSourceLicence(),
    tags: ['meme', ...titleWords(t.name)],
  };
}

/**
 * Meme candidates for a scene query. When the query matches a Knowledge Book
 * meme template, that template's Imgflip match is preferred first; the rest
 * are query-ranked Imgflip templates, then Giphy motion memes (only when
 * GIPHY_API_KEY is set — otherwise Giphy is skipped silently).
 */
export async function searchMemeTemplates(
  query: string,
  memeEntry?: ReturnType<typeof lookupMemeTemplateByName>
): Promise<StockCandidate[]> {
  const out: StockCandidate[] = [];
  const templates = await getImgflipTemplates();
  const seen = new Set<string>();

  if (memeEntry) {
    const match = findImgflipTemplateForMeme(
      templates,
      memeEntry.name,
      memeEntry.aliases ?? []
    );
    if (match) {
      out.push(imgflipToStock(match));
      seen.add(match.id);
    }
  }

  const ranked = rankImgflipTemplatesForQuery(
    templates.filter((t) => !seen.has(t.id)),
    query
  );
  for (const t of ranked.slice(0, Math.max(0, 5 - out.length))) {
    out.push(imgflipToStock(t));
    seen.add(t.id);
  }

  const giphyKey = process.env.GIPHY_API_KEY?.trim();
  if (giphyKey) {
    const gifs = await searchGiphyMemes(query, { apiKey: giphyKey, limit: 3 });
    for (const g of gifs) {
      out.push({
        id: `gph-${g.id}`,
        title: g.title,
        mediaUrl: g.mp4Url,
        sourcePageUrl: g.pageUrl,
        creatorCredit: g.username || 'Giphy',
        provider: 'Giphy Meme',
        mediaType: 'video',
        licence: videoSourceLicence(),
        tags: ['meme', 'giphy', ...titleWords(g.title)],
      });
    }
  }
  return out;
}

// ── yt-dlp download → verified AssetProvenance ────────────────────────────

function newAssetId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function buildDownloadedVideoAsset(input: {
  assetId: string;
  creatorId: string;
  fileName: string;
  title: string;
  sourceLabel: string;
  sourcePageUrl: string;
  creatorCredit: string;
  tags: string[];
  durationSec?: number;
  attestation: RightsAttestation;
}): AssetProvenance {
  const filePath = path.join(DATA_ROOT, input.creatorId, 'media', input.fileName);
  const verification = verifyAssetOnDisk(filePath, 'video');
  if (!verification.ok) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Already gone; the record is what matters — it is not made.
    }
    throw new Error(
      `Downloaded ${input.sourceLabel} asset failed on-disk verification (${verification.reason}).`
    );
  }
  return {
    id: input.assetId,
    title: input.title,
    kind: 'stock_fallback',
    origin: 'licensed_stock',
    source: `${input.sourceLabel} (${input.sourcePageUrl})`,
    creatorCredit: input.creatorCredit || 'Unknown creator',
    licence: input.attestation.licenceEvidence ?? videoSourceLicence(),
    commercialAllowed: input.attestation.basis !== 'attested_excerpt',
    contentText: attestationSummary(input.attestation),
    addedAt: new Date().toISOString(),
    mediaUrl: `/api/creators/${input.creatorId}/media/${input.fileName}`,
    mimeType: 'video/mp4',
    mediaKind: 'video',
    sourcePageUrl: input.sourcePageUrl,
    durationSec: input.durationSec,
    tags: [input.sourceLabel.toLowerCase().replace(/\s+/g, '_'), ...input.tags],
    verifiedAt: verification.checkedAt,
    verifiedBytes: verification.bytes,
    verification,
  };
}

async function downloadAndRecordVideo(input: {
  url: string;
  creatorId: string;
  assetIdPrefix: string;
  sourceLabel: string;
  title: string;
  creatorCredit: string;
  tags: string[];
  durationSec?: number;
  runner?: YtDlpRunner;
  attestation: RightsAttestation;
}): Promise<AssetProvenance> {
  const assetId = newAssetId(input.assetIdPrefix);
  const fileName = `${assetId}.mp4`;
  const mediaDir = path.join(DATA_ROOT, input.creatorId, 'media');
  fs.mkdirSync(mediaDir, { recursive: true });
  const outputPath = path.join(mediaDir, fileName);
  const result = await downloadVideoWithYtDlp(input.url, outputPath, {
    runner: input.runner,
  });
  if (!result.ok) {
    const err = new Error(
      `${input.sourceLabel} download failed (${result.reason}): ${result.detail}`
    );
    (err as Error & { code?: string }).code = result.reason;
    throw err;
  }
  return buildDownloadedVideoAsset({
    assetId,
    creatorId: input.creatorId,
    fileName,
    title: input.title,
    sourceLabel: input.sourceLabel,
    sourcePageUrl: input.url,
    creatorCredit: input.creatorCredit,
    tags: [...input.tags, `rights_${input.attestation.basis}`],
    durationSec: input.durationSec,
    attestation: input.attestation,
  });
}

/**
 * Downloads a YouTube search candidate with yt-dlp and records it as a
 * verified asset. Throws on any failure — the scene caller catches, records
 * the error, and falls through to the next rung (exactly like the Pixabay /
 * Openverse download failures). The thrown message carries the yt-dlp
 * reason (ytdlp_missing / too_large / timeout / download_failed).
 */
export async function downloadYouTubeCandidateAsAsset(params: {
  creatorId: string;
  candidate: StockCandidate;
  sceneNumber: number;
  runner?: YtDlpRunner;
  rightsAttestation?: unknown;
}): Promise<AssetProvenance> {
  const { creatorId, candidate } = params;
  const gate = validateRightsAttestation(params.rightsAttestation);
  if (!gate.ok) {
    const err = new Error(gate.reason);
    (err as Error & { code?: string }).code = 'rights_attestation_required';
    throw err;
  }
  if (candidate.provider !== 'YouTube Video' || !isYouTubeWatchUrl(candidate.mediaUrl)) {
    throw new Error('YouTube download expects a YouTube Video candidate with a watch URL.');
  }
  return downloadAndRecordVideo({
    url: candidate.mediaUrl,
    creatorId,
    assetIdPrefix: 'mat-yt',
    sourceLabel: 'YouTube Video',
    title: candidate.title,
    creatorCredit: candidate.creatorCredit,
    tags: candidate.tags,
    runner: params.runner,
    attestation: gate.attestation,
  });
}

/**
 * Downloads a pasted Instagram reel/post URL with yt-dlp and records it as
 * a verified asset. Instagram is never searched — only this pasted-URL path
 * exists, because there is no public Instagram search API and the app's
 * Instagram token is invalid. Licence is recorded as "licence unknown".
 * Throws on any failure; the endpoint maps the reason to its response.
 */
export async function downloadInstagramUrlAsAsset(params: {
  creatorId: string;
  url: string;
  runner?: YtDlpRunner;
  rightsAttestation?: unknown;
}): Promise<AssetProvenance> {
  const { creatorId, url } = params;
  const gate = validateRightsAttestation(params.rightsAttestation);
  if (!gate.ok) {
    const err = new Error(gate.reason);
    (err as Error & { code?: string }).code = 'rights_attestation_required';
    throw err;
  }
  const shortcode = extractInstagramShortcode(url);
  if (!isInstagramUrl(url) || !shortcode) {
    throw new Error('That does not look like an Instagram reel or post URL.');
  }
  return downloadAndRecordVideo({
    url,
    creatorId,
    assetIdPrefix: 'mat-ig',
    sourceLabel: 'Instagram Video',
    title: `Instagram Video — ${shortcode}`,
    creatorCredit: 'Instagram',
    tags: ['instagram_video', shortcode.toLowerCase()],
    runner: params.runner,
    attestation: gate.attestation,
  });
}
