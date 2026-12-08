import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import {
  detectBpmFromPcm16,
  isSafeOpenverseAudioUrl,
  type BpmDetectionResult,
} from '../src/lib/audioProcessing';
import { normalizeLicenceLabel } from '../src/lib/mediaSourcing';
import { cloudflareConfigDetail } from '../src/lib/qualityPipeline';
import type {
  GeminiKeySource,
  OpenverseTrackResult,
  ProviderProbeResult,
} from '../src/types/studio';
import { probeGeminiConnection } from './geminiPipeline';
import { resolveCloudflareConfig, resolveMetaModelApiKey, resolveYouTubeApiKey } from './multiLlm';
import { checkElevenLabsBalanceBeforeRun, isEdgeTtsInstalled } from './voiceChain';

const MAX_AUDIO_DOWNLOAD_BYTES = 8 * 1024 * 1024; // 8 MB safety limit
const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');

const providerProbeCache = new Map<string, ProviderProbeResult>();

function isPiperInstalled(): boolean {
  try {
    execFileSync('piper', ['--help'], {
      timeout: 2000,
      stdio: ['ignore', 'ignore', 'ignore'],
    });
    return true;
  } catch {
    try {
      execFileSync('python3', ['-c', 'import piper'], {
        timeout: 2000,
        stdio: ['ignore', 'ignore', 'ignore'],
      });
      return true;
    } catch {
      return false;
    }
  }
}

function maskEnvKey(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || /^MY_[A-Z0-9_]+$/.test(trimmed)) return null;
  // NEVER print, slice, or expose ANY characters of any API key
  return 'Present in server env (value hidden)';
}

function getEnvValue(name: string): string | null {
  const raw = process.env[name]?.trim();
  if (!raw || /^MY_[A-Z0-9_]+$/.test(raw)) return null;
  return raw;
}

const MOOD_QUERY_MAP: Record<string, string> = {
  phonk: 'phonk beat',
  cinematic: 'cinematic dark beat',
  'lo-fi': 'lofi chill beat',
  upbeat: 'upbeat electronic beat',
};

interface RawOpenverseAudioItem {
  id?: string;
  title?: string;
  creator?: string;
  license?: string;
  license_version?: string;
  license_url?: string;
  foreign_landing_url?: string;
  url?: string;
  duration?: number; // milliseconds in Openverse API
  tags?: Array<{ name?: string }>;
}

/**
 * Real Openverse Audio API search. Never gates fetches on licence grounds;
 * always records the source URL and exact licence (or "licence unknown").
 */
export async function searchOpenverseTracks(params: {
  mood?: string;
  query?: string;
}): Promise<{
  mood: string;
  queryUsed: string;
  totalMatches: number;
  latencyMs: number;
  tracks: OpenverseTrackResult[];
}> {
  const moodKey = (params.mood || 'cinematic').toLowerCase();
  const baseMoodQuery = MOOD_QUERY_MAP[moodKey] ?? 'cinematic beat';
  const custom = params.query?.trim();
  const queryUsed = custom ? `${custom}` : baseMoodQuery;

  const url = new URL('https://api.openverse.org/v1/audio/');
  url.searchParams.set('q', queryUsed);
  url.searchParams.set('page_size', '18');

  const t0 = Date.now();
  const resp = await fetch(url.toString(), {
    headers: { 'User-Agent': 'creator-studio-local/1.0' },
    signal: AbortSignal.timeout(10_000),
  });
  const latencyMs = Date.now() - t0;

  if (!resp.ok) {
    throw new Error(`Openverse API returned HTTP ${resp.status}.`);
  }

  const data = (await resp.json()) as {
    result_count?: number;
    results?: RawOpenverseAudioItem[];
  };

  const results = Array.isArray(data.results) ? data.results : [];
  const scored: Array<{ track: OpenverseTrackResult; rank: number }> = [];

  for (const item of results) {
    if (!item.url || !isSafeOpenverseAudioUrl(item.url)) continue;

    const durSec =
      typeof item.duration === 'number' && item.duration > 0
        ? Math.round((item.duration / 1000) * 10) / 10
        : 0;
    // Skip tiny sound effects (< 6s) or giant podcasts (> 420s)
    if (durSec > 0 && (durSec < 6 || durSec > 420)) continue;

    const licRaw = (item.license || '').toLowerCase();
    const licenceLabel = normalizeLicenceLabel(item.license, item.license_version);
    const rank = licRaw === 'cc0' || licRaw === 'pdm' ? 0 : licRaw === 'by' ? 1 : 2;

    scored.push({
      rank,
      track: {
        id: item.id || `ov-${scored.length}`,
        title: (item.title || 'Untitled Openverse Track').trim().slice(0, 120),
        creator: (item.creator || 'Unknown creator — check source page').trim().slice(0, 80),
        licence: licenceLabel,
        licenceUrl: item.license_url || item.foreign_landing_url || item.url,
        sourcePageUrl: item.foreign_landing_url || item.url,
        audioUrl: item.url,
        durationSec: durSec,
        tags: (item.tags ?? [])
          .map((t) => (t.name || '').trim())
          .filter(Boolean)
          .slice(0, 5),
        mood: moodKey,
      },
    });
  }

  scored.sort((a, b) => a.rank - b.rank);
  const tracks = scored.slice(0, 10).map((s) => s.track);

  return {
    mood: moodKey,
    queryUsed,
    totalMatches: data.result_count ?? tracks.length,
    latencyMs,
    tracks,
  };
}

function pickAudioExt(contentType: string, rawUrl: string): string {
  const ct = contentType.toLowerCase();
  if (ct.includes('wav')) return '.wav';
  if (ct.includes('ogg')) return '.ogg';
  if (ct.includes('mpeg') || ct.includes('mp3')) return '.mp3';
  if (ct.includes('flac')) return '.flac';
  const cleanPath = rawUrl.split('?')[0].toLowerCase();
  if (cleanPath.endsWith('.wav')) return '.wav';
  if (cleanPath.endsWith('.ogg')) return '.ogg';
  if (cleanPath.endsWith('.flac')) return '.flac';
  return '.mp3';
}

function probeDurationWithFfprobe(filePath: string): number | null {
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { encoding: 'utf8', timeout: 6000, stdio: ['ignore', 'pipe', 'pipe'] }
    ).trim();
    const val = Number(out);
    return Number.isFinite(val) && val > 0 ? Math.round(val * 10) / 10 : null;
  } catch {
    return null;
  }
}

/**
 * Downloads a verified commercial Openverse audio track to local creator storage,
 * decodes mono 22.05kHz PCM via local FFmpeg, and runs deterministic BPM detection.
 */
export async function downloadAndAnalyzeOpenverseTrack(params: {
  creatorId: string;
  assetId: string;
  audioUrl: string;
  fallbackDurationSec?: number;
}): Promise<{
  localMediaUrl: string;
  fileName: string;
  fileSizeBytes: number;
  durationSec: number;
  bpmResult: BpmDetectionResult;
}> {
  if (!isSafeOpenverseAudioUrl(params.audioUrl)) {
    throw new Error('Blocked unsafe audio URL. Only public HTTPS Openverse audio URLs are allowed.');
  }

  const resp = await fetch(params.audioUrl, {
    headers: { 'User-Agent': 'creator-studio-local/1.0' },
    redirect: 'follow',
    signal: AbortSignal.timeout(18_000),
  });

  if (!resp.ok) {
    throw new Error(`Could not download audio track (HTTP ${resp.status}).`);
  }

  // Re-verify final redirected URL against SSRF rules
  if (resp.url && !isSafeOpenverseAudioUrl(resp.url)) {
    throw new Error('Blocked unsafe redirect target while downloading audio.');
  }

  const contentType = resp.headers.get('content-type') || '';
  if (
    contentType &&
    !contentType.toLowerCase().includes('audio/') &&
    !contentType.toLowerCase().includes('application/octet-stream') &&
    !contentType.toLowerCase().includes('application/ogg')
  ) {
    throw new Error(`Remote file is not an audio stream (Content-Type: ${contentType}).`);
  }

  const contentLenHeader = Number(resp.headers.get('content-length') || '0');
  if (contentLenHeader > MAX_AUDIO_DOWNLOAD_BYTES) {
    throw new Error(
      `Track exceeds ${Math.round(MAX_AUDIO_DOWNLOAD_BYTES / (1024 * 1024))} MB limit. Pick a shorter track.`
    );
  }

  const arrayBuf = await resp.arrayBuffer();
  if (arrayBuf.byteLength === 0) {
    throw new Error('Downloaded audio file was empty.');
  }
  if (arrayBuf.byteLength > MAX_AUDIO_DOWNLOAD_BYTES) {
    throw new Error(
      `Track exceeds ${Math.round(MAX_AUDIO_DOWNLOAD_BYTES / (1024 * 1024))} MB limit.`
    );
  }

  const ext = pickAudioExt(contentType, resp.url || params.audioUrl);
  const safeFileName = `${params.assetId.replace(/[^a-zA-Z0-9_-]/g, '')}${ext}`;
  const audioDir = path.join(DATA_ROOT, params.creatorId, 'audio');
  fs.mkdirSync(audioDir, { recursive: true });
  const savedPath = path.join(audioDir, safeFileName);
  fs.writeFileSync(savedPath, Buffer.from(arrayBuf));

  const probedDuration = probeDurationWithFfprobe(savedPath);
  const durationSec = probedDuration ?? params.fallbackDurationSec ?? 0;

  // Decode up to 30s to mono 22050 Hz 16-bit PCM using local FFmpeg for deterministic BPM detection
  let bpmResult: BpmDetectionResult;
  try {
    const pcmBuf = execFileSync(
      'ffmpeg',
      ['-v', 'error', '-i', savedPath, '-t', '30', '-f', 's16le', '-ac', '1', '-ar', '22050', 'pipe:1'],
      { maxBuffer: 4 * 1024 * 1024, timeout: 12_000, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    const sampleCount = Math.floor(pcmBuf.length / 2);
    const samples = new Int16Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      samples[i] = pcmBuf.readInt16LE(i * 2);
    }
    bpmResult = detectBpmFromPcm16(samples, 22050);
  } catch (ffErr) {
    bpmResult = {
      bpm: null,
      confidence: 0,
      beatIntervalSec: null,
      detected: false,
      note: `Could not decode audio with FFmpeg for BPM analysis (${
        ffErr instanceof Error ? ffErr.message.slice(0, 80) : 'decode error'
      }) — falling back to timed scene cuts.`,
    };
  }

  return {
    localMediaUrl: `/api/creators/${params.creatorId}/audio/${safeFileName}`,
    fileName: safeFileName,
    fileSizeBytes: arrayBuf.byteLength,
    durationSec,
    bpmResult,
  };
}

/**
 * Returns honest local provider configuration status (plus any cached live probe results).
 * NEVER marks a provider as "Working" without a real live probe succeeding.
 */
export function getAllProvidersStatus(keySource: GeminiKeySource = 'platform'): ProviderProbeResult[] {
  const now = new Date().toISOString();
  const geminiEnvVar = keySource === 'user_env' ? 'USER_GEMINI_API_KEY' : 'GEMINI_API_KEY';
  const geminiVal = getEnvValue(geminiEnvVar);
  const pexelsVal = getEnvValue('PEXELS_API_KEY');
  const pixabayVal = getEnvValue('PIXABAY_API_KEY');
  const elevenVal = getEnvValue('ELEVENLABS_API_KEY');
  const elevenPaid = process.env.ELEVENLABS_PAID_TIER === 'true';
  const igVal = getEnvValue('INSTAGRAM_ACCESS_TOKEN');
  const ytVal = resolveYouTubeApiKey() ?? getEnvValue('YOUTUBE_CLIENT_ID');
  const driveVal = getEnvValue('GOOGLE_DRIVE_ACCESS_TOKEN');
  const metaVal = resolveMetaModelApiKey();
  const openaiVal = getEnvValue('OPENAI_API_KEY');
  const grokVal = getEnvValue('XAI_API_KEY') ?? getEnvValue('GROK_API_KEY');
  const openrouterVal = getEnvValue('OPENROUTER_API_KEY');
  const groqVal = getEnvValue('GROQ_API_KEY');
  const cloudflareCfg = resolveCloudflareConfig();
  const sambanovaVal = getEnvValue('SAMBANOVA_API_KEY');
  const anthropicVal = getEnvValue('ANTHROPIC_API_KEY');
  const freesoundVal = getEnvValue('FREESOUND_API_KEY');
  const edgeInstalled = isEdgeTtsInstalled();
  const piperInstalled = isPiperInstalled();

  // A cached probe from before a secret was added/removed must not
  // override current env configuration (live bug 8 Dec 2026: Groq
  // showed "not set" after its key was added). Drop mismatches.
  const configuredById: Record<string, boolean> = {
    groq: Boolean(groqVal),
    cloudflare: Boolean(cloudflareCfg),
    openrouter: Boolean(openrouterVal),
    grok: Boolean(grokVal),
    openai: Boolean(openaiVal),
    pexels: Boolean(pexelsVal),
    pixabay: Boolean(pixabayVal),
    elevenlabs: Boolean(elevenVal),
    sambanova: Boolean(sambanovaVal),
  };
  for (const [id, configured] of Object.entries(configuredById)) {
    const cached = providerProbeCache.get(id);
    if (cached && cached.configured !== configured) providerProbeCache.delete(id);
  }

  const defaults: ProviderProbeResult[] = [
    {
      id: 'gemini-tts',
      name: 'Gemini TTS Voiceover (gemini-3.8-flash-lite-tts)',
      category: 'voice',
      status: geminiVal ? (providerProbeCache.get('gemini-tts')?.status ?? 'Not connected yet') : 'Not connected yet',
      envVar: geminiEnvVar,
      configured: Boolean(geminiVal),
      maskedKey: maskEnvKey(geminiVal ?? undefined),
      commercialNote: 'Prebuilt synthetic voices only (Charon, Kore, Puck, Fenrir, Aoede, Zephyr). Never clones real people. Loudness normalized to ~-16 LUFS / 0 clipped.',
      detail:
        providerProbeCache.get('gemini-tts')?.detail ??
        (geminiVal
          ? `${geminiEnvVar} detected locally. Click Test or Generate & Play TTS Test below to verify live audio.`
          : `${geminiEnvVar} not configured in local server environment.`),
      httpStatus: providerProbeCache.get('gemini-tts')?.httpStatus,
      latencyMs: providerProbeCache.get('gemini-tts')?.latencyMs,
      checkedAt: providerProbeCache.get('gemini-tts')?.checkedAt ?? now,
    },
    {
      id: 'openverse',
      name: 'Openverse Images & Audio (Public API)',
      category: 'music',
      status: providerProbeCache.get('openverse')?.status ?? 'Not connected yet',
      envVar: 'None required (free public API)',
      configured: true,
      maskedKey: 'No key needed (images + audio)',
      commercialNote:
        'Searches Openverse public images and audio with zero licence gating. Always records source URL and licence (or "licence unknown").',
      detail:
        providerProbeCache.get('openverse')?.detail ??
        'Free public image & music search ready. Click Test to verify live Openverse Images + Audio APIs.',
      httpStatus: providerProbeCache.get('openverse')?.httpStatus,
      latencyMs: providerProbeCache.get('openverse')?.latencyMs,
      checkedAt: providerProbeCache.get('openverse')?.checkedAt ?? now,
    },
    {
      id: 'pexels',
      name: 'Pexels Stock Footage & Photos API',
      category: 'stock',
      status: pexelsVal ? (providerProbeCache.get('pexels')?.status ?? 'Not connected yet') : 'Needs key',
      envVar: 'PEXELS_API_KEY',
      configured: Boolean(pexelsVal),
      maskedKey: pexelsVal ? maskEnvKey(pexelsVal) : 'Needs key (PEXELS_API_KEY not set)',
      commercialNote:
        'Free API tier available at pexels.com/api (requires PEXELS_API_KEY). Records source URL and licence metadata per asset with zero licence blocking.',
      detail:
        providerProbeCache.get('pexels')?.detail ??
        (pexelsVal
          ? 'PEXELS_API_KEY detected locally. Click Test to verify live API access.'
          : 'Needs key: PEXELS_API_KEY is not set in local server env (free Pexels API tier requires a key).'),
      httpStatus: providerProbeCache.get('pexels')?.httpStatus,
      latencyMs: providerProbeCache.get('pexels')?.latencyMs,
      checkedAt: providerProbeCache.get('pexels')?.checkedAt ?? now,
    },
    {
      id: 'pixabay',
      name: 'Pixabay Stock Media API (Images & Video)',
      category: 'stock',
      status: pixabayVal ? (providerProbeCache.get('pixabay')?.status ?? 'Not connected yet') : 'Needs key',
      envVar: 'PIXABAY_API_KEY',
      configured: Boolean(pixabayVal),
      maskedKey: pixabayVal ? maskEnvKey(pixabayVal ?? undefined) : 'Needs key (PIXABAY_API_KEY not set)',
      commercialNote:
        'Images & video stock source with 24-hour local search result caching. Records source URL and Pixabay Content Licence per asset.',
      detail:
        providerProbeCache.get('pixabay')?.detail ??
        (pixabayVal
          ? 'PIXABAY_API_KEY detected locally. Click Test to verify live API access.'
          : 'Needs key: set PIXABAY_API_KEY in local .env to enable Pixabay image/video search.'),
      httpStatus: providerProbeCache.get('pixabay')?.httpStatus,
      latencyMs: providerProbeCache.get('pixabay')?.latencyMs,
      checkedAt: providerProbeCache.get('pixabay')?.checkedAt ?? now,
    },
    {
      id: 'freesound',
      name: 'FreeSound SFX & BGM API',
      category: 'music',
      status: freesoundVal
        ? (providerProbeCache.get('freesound')?.status ?? 'Not connected yet')
        : 'Needs key',
      envVar: 'FREESOUND_API_KEY',
      configured: Boolean(freesoundVal),
      maskedKey: freesoundVal ? maskEnvKey(freesoundVal) : 'Needs key (FREESOUND_API_KEY not set)',
      commercialNote:
        'FreeSound APv2 searches CC0 / CC-BY sound effects (whooshes, transitions, risers) and ambient stems. Records exact FreeSound URL & licence.',
      detail:
        providerProbeCache.get('freesound')?.detail ??
        (freesoundVal
          ? 'FREESOUND_API_KEY detected locally. Click Test to verify live FreeSound APIv2 access.'
          : 'Needs key: set FREESOUND_API_KEY (free account key at freesound.org/apiv2/apply) to probe & fetch SFX.'),
      httpStatus: providerProbeCache.get('freesound')?.httpStatus,
      latencyMs: providerProbeCache.get('freesound')?.latencyMs,
      checkedAt: providerProbeCache.get('freesound')?.checkedAt ?? now,
    },
    {
      id: 'pixabay_music',
      name: 'Pixabay Music (Web Catalog Only — No JSON API)',
      category: 'music',
      status: providerProbeCache.get('pixabay_music')?.status ?? 'Fallback',
      envVar: 'No public JSON search API (Pixabay API is images & video only)',
      configured: false,
      maskedKey: 'Web catalog fallback only',
      commercialNote:
        'Honest status: Pixabay official REST API only supports images & video search (no public JSON API for music). Openverse Audio handles automated BGM search; download Pixabay Music tracks manually into Voice & Material if desired.',
      detail:
        providerProbeCache.get('pixabay_music')?.detail ??
        'Fallback catalog (Pixabay REST API excludes music). Click Test to check pixabay.com/music reachability.',
      httpStatus: providerProbeCache.get('pixabay_music')?.httpStatus,
      latencyMs: providerProbeCache.get('pixabay_music')?.latencyMs,
      checkedAt: providerProbeCache.get('pixabay_music')?.checkedAt ?? now,
    },
    {
      id: 'imgflip',
      name: 'Imgflip Public Meme Templates API',
      category: 'stock',
      status: providerProbeCache.get('imgflip')?.status ?? 'Not connected yet',
      envVar: 'None required for /get_memes (IMGFLIP_USERNAME/PASSWORD optional for caption_image)',
      configured: true,
      maskedKey: 'No key needed (public meme template index)',
      commercialNote:
        'Reads top viral meme templates from api.imgflip.com/get_memes cleanly without requiring credentials; records source URL and meme licence ("licence unknown").',
      detail:
        providerProbeCache.get('imgflip')?.detail ??
        'Free public meme template index ready. Click Test to fetch live template catalog from api.imgflip.com/get_memes.',
      httpStatus: providerProbeCache.get('imgflip')?.httpStatus,
      latencyMs: providerProbeCache.get('imgflip')?.latencyMs,
      checkedAt: providerProbeCache.get('imgflip')?.checkedAt ?? now,
    },
    {
      id: 'archive_org',
      name: 'archive.org (Internet Archive Stock Footage & Media)',
      category: 'stock',
      status: providerProbeCache.get('archive_org')?.status ?? 'Not connected yet',
      envVar: 'None required (free public API)',
      configured: true,
      maskedKey: 'No key needed (public search API)',
      commercialNote:
        'Free public stock footage and historical/public-domain media catalog. Records exact item source URL and licence (or "licence unknown").',
      detail:
        providerProbeCache.get('archive_org')?.detail ??
        'Click Test to probe live reachability against archive.org/advancedsearch.php.',
      httpStatus: providerProbeCache.get('archive_org')?.httpStatus,
      latencyMs: providerProbeCache.get('archive_org')?.latencyMs,
      checkedAt: providerProbeCache.get('archive_org')?.checkedAt ?? now,
    },
    {
      id: 'mixkit',
      name: 'Mixkit (Free Stock Video & Music Catalog)',
      category: 'stock',
      status: providerProbeCache.get('mixkit')?.status ?? 'Fallback',
      envVar: 'No public search API (manual / downloader URL)',
      configured: false,
      maskedKey: 'Web catalog fallback only',
      commercialNote:
        'Mixkit has no free unauthenticated JSON search API. Use Mixkit web URLs via built-in HTTPS / yt-dlp downloader; records source URL and licence (or "licence unknown").',
      detail:
        providerProbeCache.get('mixkit')?.detail ??
        'Fallback catalog (no automated search API). Click Test to probe mixkit.co reachability.',
      httpStatus: providerProbeCache.get('mixkit')?.httpStatus,
      latencyMs: providerProbeCache.get('mixkit')?.latencyMs,
      checkedAt: providerProbeCache.get('mixkit')?.checkedAt ?? now,
    },
    {
      id: 'coverr',
      name: 'Coverr (Free Stock Footage Catalog)',
      category: 'stock',
      status: providerProbeCache.get('coverr')?.status ?? 'Fallback',
      envVar: 'No public free API (manual / downloader URL)',
      configured: false,
      maskedKey: 'Web catalog fallback only',
      commercialNote:
        'Coverr does not offer a free open search API without partner credentials. Use Coverr clip URLs via HTTPS / yt-dlp downloader; records source URL and licence.',
      detail:
        providerProbeCache.get('coverr')?.detail ??
        'Fallback catalog (no free automated search API). Click Test to probe coverr.co reachability.',
      httpStatus: providerProbeCache.get('coverr')?.httpStatus,
      latencyMs: providerProbeCache.get('coverr')?.latencyMs,
      checkedAt: providerProbeCache.get('coverr')?.checkedAt ?? now,
    },
    {
      id: 'videvo',
      name: 'Videvo (Stock Video & Motion Clips)',
      category: 'stock',
      status: providerProbeCache.get('videvo')?.status ?? 'Fallback',
      envVar: 'No public API (manual / downloader URL)',
      configured: false,
      maskedKey: 'Web catalog fallback only',
      commercialNote:
        'Videvo provides free & attribution stock clips via web catalog only (no public JSON API). Records source URL and licence (or "licence unknown") on import.',
      detail:
        providerProbeCache.get('videvo')?.detail ??
        'Fallback catalog (no automated search API). Click Test to probe videvo.net reachability.',
      httpStatus: providerProbeCache.get('videvo')?.httpStatus,
      latencyMs: providerProbeCache.get('videvo')?.latencyMs,
      checkedAt: providerProbeCache.get('videvo')?.checkedAt ?? now,
    },
    {
      id: 'yarn_co',
      name: 'Yarn.co / getyarn.io (Top Choice — Movie Dialogue Clips)',
      category: 'stock',
      status: providerProbeCache.get('yarn_co')?.status ?? 'Fallback',
      envVar: 'No public API (web dialogue search · reel DfWt_wpPQzN)',
      configured: false,
      maskedKey: 'Web clip-finder catalog',
      commercialNote:
        'Top choice clip-finding site (Knowledge Book reel DfWt_wpPQzN): searches exact movie/TV clips by spoken dialogue. Marked [Fallback] because there is no official automation API; record Yarn URL & licence (or "licence unknown").',
      detail:
        providerProbeCache.get('yarn_co')?.detail ??
        'Fallback clip-finder by dialogue. Click Test to probe getyarn.io reachability.',
      httpStatus: providerProbeCache.get('yarn_co')?.httpStatus,
      latencyMs: providerProbeCache.get('yarn_co')?.latencyMs,
      checkedAt: providerProbeCache.get('yarn_co')?.checkedAt ?? now,
    },
    {
      id: 'clipcafe',
      name: 'Clipcafe (Movie Dialogue Clip Finder)',
      category: 'stock',
      status: providerProbeCache.get('clipcafe')?.status ?? 'Fallback',
      envVar: 'No free public search API (reel DfWt_wpPQzN)',
      configured: false,
      maskedKey: 'Web clip-finder catalog',
      commercialNote:
        'Searches movie dialogue scenes by quote/mood (Knowledge Book reel DfWt_wpPQzN). Records clip URL & licence (or "licence unknown").',
      detail:
        providerProbeCache.get('clipcafe')?.detail ??
        'Fallback dialogue clip-finder. Click Test to probe clip.cafe reachability.',
      httpStatus: providerProbeCache.get('clipcafe')?.httpStatus,
      latencyMs: providerProbeCache.get('clipcafe')?.latencyMs,
      checkedAt: providerProbeCache.get('clipcafe')?.checkedAt ?? now,
    },
    {
      id: 'playphrase_me',
      name: 'Playphrase.me (Multi-Movie Dialogue Phrase Matcher)',
      category: 'stock',
      status: providerProbeCache.get('playphrase_me')?.status ?? 'Fallback',
      envVar: 'No public API (web dialogue search · reel DfWt_wpPQzN)',
      configured: false,
      maskedKey: 'Web clip-finder catalog',
      commercialNote:
        'Matches spoken dialogue phrases across multiple films for rapid-fire cuts (Knowledge Book reel DfWt_wpPQzN). Records URL & licence ("licence unknown" if undetermined).',
      detail:
        providerProbeCache.get('playphrase_me')?.detail ??
        'Fallback phrase clip-finder. Click Test to probe playphrase.me reachability.',
      httpStatus: providerProbeCache.get('playphrase_me')?.httpStatus,
      latencyMs: providerProbeCache.get('playphrase_me')?.latencyMs,
      checkedAt: providerProbeCache.get('playphrase_me')?.checkedAt ?? now,
    },
    {
      id: 'elevenlabs',
      name: 'ElevenLabs Voice API (Paid Commercial Tier Only)',
      category: 'voice',
      status:
        elevenVal && elevenPaid
          ? (providerProbeCache.get('elevenlabs')?.status ?? 'Not connected yet')
          : 'Not connected yet',
      envVar: 'ELEVENLABS_API_KEY + ELEVENLABS_PAID_TIER=true',
      configured: Boolean(elevenVal && elevenPaid),
      maskedKey: maskEnvKey(elevenVal ?? undefined),
      commercialNote:
        'WARNING: ElevenLabs Free plan is strictly NON-COMMERCIAL and is blocked from commercial reels. Legacy Default voices expire 31 Dec 2026 (use Infinity voices on Paid tier only).',
      detail:
        providerProbeCache.get('elevenlabs')?.detail ??
        (elevenVal && !elevenPaid
          ? 'ELEVENLABS_API_KEY detected, but ELEVENLABS_PAID_TIER=true is not confirmed. Free tier is non-commercial — using Gemini TTS instead.'
          : elevenVal
          ? 'ELEVENLABS_API_KEY + Paid tier flag detected. Click Test to verify live paid subscription status.'
          : 'Not connected yet. Free Gemini TTS (Charon/Kore/Puck/Fenrir/Aoede) is active instead.'),
      httpStatus: providerProbeCache.get('elevenlabs')?.httpStatus,
      latencyMs: providerProbeCache.get('elevenlabs')?.latencyMs,
      checkedAt: providerProbeCache.get('elevenlabs')?.checkedAt ?? now,
    },
    {
      id: 'instagram',
      name: 'Instagram Graph API v26.0 (Stage 1 Read-Only Insights)',
      category: 'platform',
      status: igVal ? (providerProbeCache.get('instagram')?.status ?? 'Not connected yet') : 'Not connected yet',
      envVar: 'INSTAGRAM_ACCESS_TOKEN',
      configured: Boolean(igVal),
      maskedKey: maskEnvKey(igVal ?? undefined),
      commercialNote: 'Stage 1: Read-only Insights & manual handover ONLY. Auto-publishing, bots, scrapers, and auto-DMs are hard-disabled.',
      detail:
        providerProbeCache.get('instagram')?.detail ??
        (igVal
          ? 'INSTAGRAM_ACCESS_TOKEN detected locally. Click Test to probe Graph v26.0 /me endpoint.'
          : 'Not connected yet. Manual handover + manual Results entry active. Needs Public Creator IG account + Meta App Review.'),
      httpStatus: providerProbeCache.get('instagram')?.httpStatus,
      latencyMs: providerProbeCache.get('instagram')?.latencyMs,
      checkedAt: providerProbeCache.get('instagram')?.checkedAt ?? now,
    },
    {
      id: 'youtube',
      name: 'YouTube Data API v3 (Stage 1 Shorts Handover)',
      category: 'platform',
      status: ytVal ? (providerProbeCache.get('youtube')?.status ?? 'Not connected yet') : 'Not connected yet',
      envVar: 'YOUTUBE_API_KEY or YOUTUBE_CLIENT_ID',
      configured: Boolean(ytVal),
      maskedKey: maskEnvKey(ytVal ?? undefined),
      commercialNote: 'Stage 1: Manual Shorts handover (title, description, Altered/Synthetic disclosure answer). Zero auto-publishing.',
      detail:
        providerProbeCache.get('youtube')?.detail ??
        (ytVal
          ? 'YouTube credential detected locally. Click Test to verify live YouTube Data API v3 reachability.'
          : 'Not connected yet. Studio generates complete manual YouTube Shorts handover copy without needing an API key.'),
      httpStatus: providerProbeCache.get('youtube')?.httpStatus,
      latencyMs: providerProbeCache.get('youtube')?.latencyMs,
      checkedAt: providerProbeCache.get('youtube')?.checkedAt ?? now,
    },
    {
      id: 'google-drive',
      name: 'Google Drive Footage Sync (Optional Storage)',
      category: 'storage',
      status: driveVal ? (providerProbeCache.get('google-drive')?.status ?? 'Not connected yet') : 'Not connected yet',
      envVar: 'GOOGLE_DRIVE_ACCESS_TOKEN',
      configured: Boolean(driveVal),
      maskedKey: maskEnvKey(driveVal ?? undefined),
      commercialNote: 'Optional cloud footage backup. Local-first storage (data/creators/<id>/) already holds all creator assets privately on disk.',
      detail:
        providerProbeCache.get('google-drive')?.detail ??
        (driveVal
          ? 'GOOGLE_DRIVE_ACCESS_TOKEN detected locally. Click Test to verify Drive API access.'
          : 'Not connected yet. Upload clips/images/transcripts directly into local creator storage in Voice & Material.'),
      httpStatus: providerProbeCache.get('google-drive')?.httpStatus,
      latencyMs: providerProbeCache.get('google-drive')?.latencyMs,
      checkedAt: providerProbeCache.get('google-drive')?.checkedAt ?? now,
    },
    {
      id: 'meta',
      name: 'Meta Model API (Multi-LLM Fallback #2 · muse-spark-1.3 · PAID opt-in)',
      category: 'llm',
      status: metaVal ? (providerProbeCache.get('meta')?.status ?? 'Not connected yet') : 'Not connected yet',
      envVar: 'MODEL_API_KEY (alias META_MODEL_API_KEY)',
      configured: Boolean(metaVal),
      maskedKey: maskEnvKey(metaVal ?? undefined),
      commercialNote: 'Paid provider: usage bills to your Meta Model API account (dev.meta.ai). Takes over for Council/hooks/captions if Gemini hits HTTP 429. Skipped cleanly when no key is set.',
      detail:
        providerProbeCache.get('meta')?.detail ??
        (metaVal
          ? 'Meta Model API key present in server env. Click Test to verify live access.'
          : 'Not connected yet. Optional: create a key at dev.meta.ai and add MODEL_API_KEY in AI Studio Secrets or local .env to enable Meta fallback.'),
      httpStatus: providerProbeCache.get('meta')?.httpStatus,
      latencyMs: providerProbeCache.get('meta')?.latencyMs,
      checkedAt: providerProbeCache.get('meta')?.checkedAt ?? now,
    },
    {
      id: 'openai',
      name: 'OpenAI (Multi-LLM Fallback #3 · gpt-4o-mini Text & Vision)',
      category: 'llm',
      status: openaiVal ? (providerProbeCache.get('openai')?.status ?? 'Not connected yet') : 'Not connected yet',
      envVar: 'OPENAI_API_KEY',
      configured: Boolean(openaiVal),
      maskedKey: maskEnvKey(openaiVal ?? undefined),
      commercialNote: 'Takes over automatically for Council, hooks, captions, and Eyes Vision if Gemini hits HTTP 429.',
      detail:
        providerProbeCache.get('openai')?.detail ??
        (openaiVal
          ? 'OpenAI key present in server env. Click Test to verify live access.'
          : 'Not connected yet. Add OPENAI_API_KEY in AI Studio Secrets or local .env to enable OpenAI fallback.'),
      httpStatus: providerProbeCache.get('openai')?.httpStatus,
      latencyMs: providerProbeCache.get('openai')?.latencyMs,
      checkedAt: providerProbeCache.get('openai')?.checkedAt ?? now,
    },
    {
      id: 'grok',
      name: 'Grok / xAI (Multi-LLM Fallback #4 · grok-4.3)',
      category: 'llm',
      status: grokVal ? (providerProbeCache.get('grok')?.status ?? 'Not connected yet') : 'Not connected yet',
      envVar: 'XAI_API_KEY or GROK_API_KEY',
      configured: Boolean(grokVal),
      maskedKey: maskEnvKey(grokVal ?? undefined),
      commercialNote: 'Takes over automatically if both Gemini and OpenAI are rate-limited or out of balance.',
      detail:
        providerProbeCache.get('grok')?.detail ??
        (grokVal
          ? 'Grok key present in server env. Click Test to verify live access.'
          : 'Not connected yet. Add XAI_API_KEY in AI Studio Secrets or local .env to enable Grok fallback.'),
      httpStatus: providerProbeCache.get('grok')?.httpStatus,
      latencyMs: providerProbeCache.get('grok')?.latencyMs,
      checkedAt: providerProbeCache.get('grok')?.checkedAt ?? now,
    },
    {
      id: 'groq',
      name: 'Groq (Free fallback #1 · openai/gpt-oss-120b)',
      category: 'llm',
      status: groqVal ? (providerProbeCache.get('groq')?.status ?? 'Not connected yet') : 'Not connected yet',
      envVar: 'GROQ_API_KEY',
      configured: Boolean(groqVal),
      maskedKey: maskEnvKey(groqVal ?? undefined),
      commercialNote: 'Free tier (30 RPM / 1,000 req/day per model). Skipped cleanly when no key is set.',
      detail:
        providerProbeCache.get('groq')?.detail ??
        (groqVal
          ? 'Groq key present in server env. Click Test to verify live access.'
          : 'Not connected yet. Free: create a key at console.groq.com/keys and add GROQ_API_KEY in AI Studio Secrets or local .env.'),
      httpStatus: providerProbeCache.get('groq')?.httpStatus,
      latencyMs: providerProbeCache.get('groq')?.latencyMs,
      checkedAt: providerProbeCache.get('groq')?.checkedAt ?? now,
    },
    {
      id: 'cloudflare',
      name: 'Cloudflare Workers AI (Free fallback #2 · @cf/openai/gpt-oss-20b)',
      category: 'llm',
      status: cloudflareCfg ? (providerProbeCache.get('cloudflare')?.status ?? 'Not connected yet') : 'Not connected yet',
      envVar: 'CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID',
      configured: Boolean(cloudflareCfg),
      maskedKey: maskEnvKey(cloudflareCfg?.apiToken),
      commercialNote: 'Free tier: 10,000 Neurons/day, resets 00:00 UTC, no surprise billing. Needs BOTH token and account id; skipped unless both are set.',
      detail:
        providerProbeCache.get('cloudflare')?.detail ??
        cloudflareConfigDetail(
          Boolean(getEnvValue('CLOUDFLARE_API_TOKEN')),
          Boolean(getEnvValue('CLOUDFLARE_ACCOUNT_ID'))
        ),
      httpStatus: providerProbeCache.get('cloudflare')?.httpStatus,
      latencyMs: providerProbeCache.get('cloudflare')?.latencyMs,
      checkedAt: providerProbeCache.get('cloudflare')?.checkedAt ?? now,
    },
    {
      id: 'openrouter',
      name: 'OpenRouter Free Models (Free fallback #3 · openrouter/free router)',
      category: 'llm',
      status: openrouterVal ? (providerProbeCache.get('openrouter')?.status ?? 'Not connected yet') : 'Not connected yet',
      envVar: 'OPENROUTER_API_KEY',
      configured: Boolean(openrouterVal),
      maskedKey: maskEnvKey(openrouterVal ?? undefined),
      commercialNote: 'Zero-cost free-model safety net when paid LLM quotas are exhausted.',
      detail:
        providerProbeCache.get('openrouter')?.detail ??
        (openrouterVal
          ? 'OpenRouter key present in server env. Click Test to verify free-model reachability.'
          : 'Not connected yet. Add OPENROUTER_API_KEY in AI Studio Secrets or local .env to enable free-model fallback.'),
      httpStatus: providerProbeCache.get('openrouter')?.httpStatus,
      latencyMs: providerProbeCache.get('openrouter')?.latencyMs,
      checkedAt: providerProbeCache.get('openrouter')?.checkedAt ?? now,
    },
    {
      id: 'sambanova',
      name: 'SambaNova (Free fallback #4 · gpt-oss-120b · Preview, spillover)',
      category: 'llm',
      status: sambanovaVal ? (providerProbeCache.get('sambanova')?.status ?? 'Not connected yet') : 'Not connected yet',
      envVar: 'SAMBANOVA_API_KEY',
      configured: Boolean(sambanovaVal),
      maskedKey: maskEnvKey(sambanovaVal ?? undefined),
      commercialNote: 'Free tier while no payment method is linked; Preview models, 20 req/day each — last-resort spillover only. Skipped cleanly when no key is set.',
      detail:
        providerProbeCache.get('sambanova')?.detail ??
        (sambanovaVal
          ? 'SambaNova key present in server env. Click Test to verify live access.'
          : 'Not connected yet. Free: create a key at cloud.sambanova.ai and add SAMBANOVA_API_KEY in AI Studio Secrets or local .env.'),
      httpStatus: providerProbeCache.get('sambanova')?.httpStatus,
      latencyMs: providerProbeCache.get('sambanova')?.latencyMs,
      checkedAt: providerProbeCache.get('sambanova')?.checkedAt ?? now,
    },
    {
      id: 'anthropic',
      name: 'Anthropic Claude API',
      category: 'llm',
      status: anthropicVal ? (providerProbeCache.get('anthropic')?.status ?? 'Not connected yet') : 'Not set — intentionally skipped',
      envVar: 'ANTHROPIC_API_KEY',
      configured: Boolean(anthropicVal),
      maskedKey: anthropicVal ? maskEnvKey(anthropicVal) : 'Not set — intentionally skipped',
      commercialNote: 'Intentionally skipped (paid model; not in multi-LLM council: Gemini → Meta (opt-in paid) → OpenAI → Grok → OpenRouter).',
      detail:
        providerProbeCache.get('anthropic')?.detail ??
        (anthropicVal
          ? 'ANTHROPIC_API_KEY detected locally. Click Test to verify live API access.'
          : 'Not set — intentionally skipped. Anthropic is paid and not in the multi-LLM council (Gemini → Meta (opt-in paid) → OpenAI → Grok → OpenRouter).'),
      httpStatus: providerProbeCache.get('anthropic')?.httpStatus,
      latencyMs: providerProbeCache.get('anthropic')?.latencyMs,
      checkedAt: providerProbeCache.get('anthropic')?.checkedAt ?? now,
    },
    {
      id: 'edge-tts',
      name: 'edge-tts (Free Local Voiceover Fallback)',
      category: 'voice',
      status: edgeInstalled ? 'Working' : 'Unavailable',
      envVar: 'Local CLI (no API key needed)',
      configured: edgeInstalled,
      maskedKey: edgeInstalled ? 'Installed locally' : 'Not installed in AI Studio preview',
      commercialNote: 'Free fallback voiceover path when ElevenLabs Paid and Gemini TTS are unavailable.',
      detail: edgeInstalled
        ? 'edge-tts CLI detected locally and ready as free fallback.'
        : 'Unavailable in this AI Studio cloud preview container (install edge-tts locally on desktop). Gemini TTS is active.',
      checkedAt: now,
    },
    {
      id: 'piper',
      name: 'Piper Local Neural TTS (Offline Voiceover Fallback)',
      category: 'voice',
      status: piperInstalled ? 'Working' : 'Unavailable',
      envVar: 'Local binary / Python piper-tts (no API key needed)',
      configured: piperInstalled,
      maskedKey: piperInstalled ? 'Installed locally' : 'Not installed in AI Studio preview',
      commercialNote: 'Fast offline open-source neural TTS for desktop runs. Gemini TTS handles narration in cloud preview.',
      detail: piperInstalled
        ? 'Piper TTS binary detected locally and ready.'
        : 'Unavailable in this AI Studio cloud preview container (not installed on host). Gemini TTS is active.',
      checkedAt: now,
    },
    {
      id: 'buffer',
      name: 'Buffer Scheduling API (Optional External Queue)',
      category: 'scheduling',
      status: getEnvValue('BUFFER_ACCESS_TOKEN')
        ? (providerProbeCache.get('buffer')?.status ?? 'Not connected yet')
        : 'Not connected yet',
      envVar: 'BUFFER_ACCESS_TOKEN',
      configured: Boolean(getEnvValue('BUFFER_ACCESS_TOKEN')),
      maskedKey: maskEnvKey(getEnvValue('BUFFER_ACCESS_TOKEN') ?? undefined),
      commercialNote:
        'Not connected — add your own Buffer key in Setup to enable auto-scheduling. Manual handover scheduling works locally without Buffer (never fakes a Buffer post).',
      detail:
        providerProbeCache.get('buffer')?.detail ??
        (getEnvValue('BUFFER_ACCESS_TOKEN')
          ? 'BUFFER_ACCESS_TOKEN present in server env. Click Test to verify live Buffer API access.'
          : 'Not connected — add your own Buffer key in Setup to enable auto-scheduling. Manual handover scheduling works locally without it.'),
      httpStatus: providerProbeCache.get('buffer')?.httpStatus,
      latencyMs: providerProbeCache.get('buffer')?.latencyMs,
      checkedAt: providerProbeCache.get('buffer')?.checkedAt ?? now,
    },
    {
      id: 'cardboard',
      name: 'Cardboard Remote MCP (Streamable HTTP · OAuth)',
      category: 'editing',
      status: getEnvValue('CARDBOARD_ACCESS_TOKEN')
        ? (providerProbeCache.get('cardboard')?.status ?? 'Not connected yet')
        : 'Not connected yet',
      envVar: 'OAuth (cardboard.ai) / CARDBOARD_ACCESS_TOKEN',
      configured: Boolean(getEnvValue('CARDBOARD_ACCESS_TOKEN')),
      maskedKey: maskEnvKey(getEnvValue('CARDBOARD_ACCESS_TOKEN') ?? undefined),
      commercialNote:
        'Not connected — sign in at cardboard.ai. Remote MCP at https://mcp.cardboard.ai/mcp (Streamable HTTP, OAuth); FFmpeg runs as built-in fallback when disconnected.',
      detail:
        providerProbeCache.get('cardboard')?.detail ??
        (getEnvValue('CARDBOARD_ACCESS_TOKEN')
          ? 'CARDBOARD_ACCESS_TOKEN present in server env. Click Test to verify Cardboard MCP tools/list.'
          : 'Not connected — sign in at cardboard.ai. Built-in FFmpeg handles all edits until connected.'),
      httpStatus: providerProbeCache.get('cardboard')?.httpStatus,
      latencyMs: providerProbeCache.get('cardboard')?.latencyMs,
      checkedAt: providerProbeCache.get('cardboard')?.checkedAt ?? now,
    },
    {
      id: 'descript',
      name: 'Descript Script-Driven Editor (REST v1 · Remote MCP)',
      category: 'editing',
      status:
        getEnvValue('DESCRIPT_API_TOKEN') ?? getEnvValue('DESCRIPT_OAUTH_TOKEN')
          ? (providerProbeCache.get('descript')?.status ?? 'Not connected yet')
          : 'Not connected yet',
      envVar: 'DESCRIPT_API_TOKEN or Descript MCP OAuth',
      configured: Boolean(getEnvValue('DESCRIPT_API_TOKEN') ?? getEnvValue('DESCRIPT_OAUTH_TOKEN')),
      maskedKey: maskEnvKey(
        (getEnvValue('DESCRIPT_API_TOKEN') ?? getEnvValue('DESCRIPT_OAUTH_TOKEN')) ?? undefined
      ),
      commercialNote:
        "Not connected — sign in / add API key. Fallback: ProofCut's built-in script step + FFmpeg 4.4.2.",
      detail:
        providerProbeCache.get('descript')?.detail ??
        (getEnvValue('DESCRIPT_API_TOKEN') ?? getEnvValue('DESCRIPT_OAUTH_TOKEN')
          ? 'Descript credential detected locally. Click Test to verify https://descriptapi.com/v1/status.'
          : "Not connected — sign in / add API key. Fallback: ProofCut's built-in script step + FFmpeg."),
      httpStatus: providerProbeCache.get('descript')?.httpStatus,
      latencyMs: providerProbeCache.get('descript')?.latencyMs,
      checkedAt: providerProbeCache.get('descript')?.checkedAt ?? now,
    },
    {
      id: 'google-docs',
      name: 'Google Docs API v1 (Live Script Source)',
      category: 'script_source',
      status: getEnvValue('GOOGLE_DOCS_ACCESS_TOKEN')
        ? (providerProbeCache.get('google-docs')?.status ?? 'Not connected yet')
        : 'Not connected yet',
      envVar: 'Google OAuth (documents.readonly) / GOOGLE_DOCS_ACCESS_TOKEN',
      configured: Boolean(getEnvValue('GOOGLE_DOCS_ACCESS_TOKEN')),
      maskedKey: maskEnvKey(getEnvValue('GOOGLE_DOCS_ACCESS_TOKEN') ?? undefined),
      commercialNote:
        "Not connected — sign in with Google. Endpoint: GET https://docs.googleapis.com/v1/documents/{documentId}. Fallback: ProofCut's built-in script step.",
      detail:
        providerProbeCache.get('google-docs')?.detail ??
        (getEnvValue('GOOGLE_DOCS_ACCESS_TOKEN')
          ? 'GOOGLE_DOCS_ACCESS_TOKEN detected locally.'
          : "Not connected — sign in with Google. Fallback: ProofCut's built-in script step."),
      httpStatus: providerProbeCache.get('google-docs')?.httpStatus,
      latencyMs: providerProbeCache.get('google-docs')?.latencyMs,
      checkedAt: providerProbeCache.get('google-docs')?.checkedAt ?? now,
    },
    {
      id: 'notion',
      name: 'Notion API v1 (Live Script Source)',
      category: 'script_source',
      status:
        getEnvValue('NOTION_API_KEY') ?? getEnvValue('NOTION_TOKEN')
          ? (providerProbeCache.get('notion')?.status ?? 'Not connected yet')
          : 'Not connected yet',
      envVar: 'NOTION_API_KEY / NOTION_TOKEN (+ Notion-Version header)',
      configured: Boolean(getEnvValue('NOTION_API_KEY') ?? getEnvValue('NOTION_TOKEN')),
      maskedKey: maskEnvKey((getEnvValue('NOTION_API_KEY') ?? getEnvValue('NOTION_TOKEN')) ?? undefined),
      commercialNote:
        "Not connected — add Notion integration. Endpoints: GET /v1/blocks/{block_id}/children, GET /v1/pages/{page_id}. Fallback: ProofCut's built-in script step.",
      detail:
        providerProbeCache.get('notion')?.detail ??
        (getEnvValue('NOTION_API_KEY') ?? getEnvValue('NOTION_TOKEN')
          ? 'Notion integration token detected locally. Click Test to verify https://api.notion.com/v1/users/me.'
          : "Not connected — add Notion integration. Fallback: ProofCut's built-in script step."),
      httpStatus: providerProbeCache.get('notion')?.httpStatus,
      latencyMs: providerProbeCache.get('notion')?.latencyMs,
      checkedAt: providerProbeCache.get('notion')?.checkedAt ?? now,
    },
  ];

  return defaults;
}

/**
 * Runs a REAL live probe against a single provider.
 * NEVER fakes Working — returns Not connected yet if env key is missing,
 * or Failed with exact HTTP/error details if the live probe fails.
 */
export async function probeSingleProvider(
  providerId: string,
  keySource: GeminiKeySource = 'platform'
): Promise<ProviderProbeResult> {
  const baseList = getAllProvidersStatus(keySource);
  const template = baseList.find((p) => p.id === providerId);
  if (!template) {
    throw new Error(`Unknown provider ID: ${providerId}`);
  }
  const checkedAt = new Date().toISOString();

  if (providerId === 'gemini-tts') {
    const t0 = Date.now();
    const probe = await probeGeminiConnection(keySource);
    const latencyMs = Date.now() - t0;
    const result: ProviderProbeResult = {
      ...template,
      status: !probe.keyConfigured ? 'Not connected yet' : probe.ttsOk ? 'Working' : 'Failed',
      detail: probe.ttsDetail,
      httpStatus: probe.ttsStatusCode,
      latencyMs,
      checkedAt,
    };
    providerProbeCache.set(providerId, result);
    return result;
  }

  if (providerId === 'openverse') {
    const t0 = Date.now();
    try {
      const [audioSearch, imgResp] = await Promise.all([
        searchOpenverseTracks({ mood: 'cinematic' }),
        fetch('https://api.openverse.org/v1/images/?q=city&page_size=1', {
          headers: { 'User-Agent': 'creator-studio-local/1.0' },
          signal: AbortSignal.timeout(8000),
        }),
      ]);
      const latencyMs = Date.now() - t0;
      const imagesOk = imgResp.ok;
      const result: ProviderProbeResult = {
        ...template,
        status: imagesOk ? 'Working' : 'Failed',
        detail: imagesOk
          ? `Live Openverse Images (HTTP ${imgResp.status}) + Audio (${audioSearch.tracks.length} tracks, ${audioSearch.totalMatches} matches) verified in ${latencyMs}ms.`
          : `Openverse Audio ok, but Openverse Images returned HTTP ${imgResp.status}.`,
        httpStatus: imgResp.status,
        latencyMs,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Unavailable',
        detail: `Openverse live probe failed: ${err instanceof Error ? err.message : 'unreachable'}.`,
        latencyMs: Date.now() - t0,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'anthropic') {
    const result: ProviderProbeResult = {
      ...template,
      status: 'Not set — intentionally skipped',
      detail: 'ANTHROPIC_API_KEY is intentionally skipped (paid model; not in multi-LLM council: Gemini → Meta (opt-in paid) → OpenAI → Grok → OpenRouter).',
      checkedAt,
    };
    providerProbeCache.set(providerId, result);
    return result;
  }

  if (providerId === 'pexels') {
    const key = getEnvValue('PEXELS_API_KEY');
    if (!key) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Needs key',
        detail: 'Needs key: PEXELS_API_KEY is not set on free API tier. Add PEXELS_API_KEY to enable live Pexels probes.',
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    const t0 = Date.now();
    try {
      const resp = await fetch('https://api.pexels.com/v1/search?query=night&per_page=1', {
        headers: { Authorization: key },
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - t0;
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Unavailable',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `Pexels API live probe succeeded (HTTP 200) in ${latencyMs}ms.`
          : `Pexels API returned HTTP ${resp.status}. Check PEXELS_API_KEY.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Unavailable',
        latencyMs: Date.now() - t0,
        detail: `Pexels probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'pixabay') {
    const key = getEnvValue('PIXABAY_API_KEY');
    if (!key) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Needs key',
        detail: 'Needs key: PIXABAY_API_KEY is not set in local server .env.',
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    const t0 = Date.now();
    try {
      const resp = await fetch(
        `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=night&per_page=3`,
        { signal: AbortSignal.timeout(8000) }
      );
      const latencyMs = Date.now() - t0;
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Unavailable',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `Pixabay API live probe succeeded (HTTP 200) in ${latencyMs}ms.`
          : `Pixabay API returned HTTP ${resp.status}.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Unavailable',
        latencyMs: Date.now() - t0,
        detail: `Pixabay probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'archive_org') {
    const t0 = Date.now();
    try {
      const resp = await fetch(
        'https://archive.org/advancedsearch.php?q=mediatype%3Amovies&fl%5B%5D=identifier&rows=1&output=json',
        {
          headers: { 'User-Agent': 'creator-studio-local/1.0' },
          signal: AbortSignal.timeout(8000),
        }
      );
      const latencyMs = Date.now() - t0;
      const data = resp.ok
        ? ((await resp.json().catch(() => ({}))) as { response?: { numFound?: number } })
        : null;
      const numFound = data?.response?.numFound;
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Unavailable',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `archive.org live probe succeeded (HTTP ${resp.status}) in ${latencyMs}ms${
              typeof numFound === 'number' ? ` · ${numFound.toLocaleString()} public movie items indexed` : ''
            }.`
          : `archive.org returned HTTP ${resp.status}.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Unavailable',
        latencyMs: Date.now() - t0,
        detail: `archive.org probe failed: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (
    providerId === 'mixkit' ||
    providerId === 'coverr' ||
    providerId === 'videvo' ||
    providerId === 'yarn_co' ||
    providerId === 'clipcafe' ||
    providerId === 'playphrase_me'
  ) {
    const targetMap: Record<string, { url: string; label: string }> = {
      mixkit: { url: 'https://mixkit.co/free-stock-video/', label: 'Mixkit' },
      coverr: { url: 'https://coverr.co/', label: 'Coverr' },
      videvo: { url: 'https://www.videvo.net/', label: 'Videvo' },
      yarn_co: { url: 'https://getyarn.io/', label: 'Yarn.co' },
      clipcafe: { url: 'https://clip.cafe/', label: 'Clipcafe' },
      playphrase_me: { url: 'https://www.playphrase.me/', label: 'Playphrase.me' },
    };
    const target = targetMap[providerId];
    const t0 = Date.now();
    try {
      const resp = await fetch(target.url, {
        headers: { 'User-Agent': 'Mozilla/5.0 creator-studio-local/1.0' },
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - t0;
      const reachable = resp.status >= 200 && resp.status < 400;
      const result: ProviderProbeResult = {
        ...template,
        status: reachable ? 'Fallback' : 'Unavailable',
        httpStatus: resp.status,
        latencyMs,
        detail: reachable
          ? `${target.label} web catalog reachable (HTTP ${resp.status}, ${latencyMs}ms). Marked [Fallback] because ${target.label} has no free unauthenticated search API — import direct clip URLs.`
          : `${target.label} probe returned HTTP ${resp.status} (${latencyMs}ms) — blocked or unavailable from this environment.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Unavailable',
        latencyMs: Date.now() - t0,
        detail: `${target.label} reachability probe failed: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'elevenlabs') {
    const t0 = Date.now();
    const bal = await checkElevenLabsBalanceBeforeRun(250);
    const latencyMs = Date.now() - t0;
    const result: ProviderProbeResult = {
      ...template,
      status: !bal.configured ? 'Not connected yet' : bal.okForText ? 'Working' : 'Failed',
      latencyMs,
      detail: bal.plainMessage,
      checkedAt,
    };
    providerProbeCache.set(providerId, result);
    return result;
  }

  if (['meta', 'openai', 'grok', 'groq', 'cloudflare', 'openrouter', 'sambanova'].includes(providerId)) {
    const cfg =
      providerId === 'meta'
        ? { key: resolveMetaModelApiKey(), url: 'https://api.meta.ai/v1/models', name: 'Meta Model API' }
        : providerId === 'openai'
        ? { key: getEnvValue('OPENAI_API_KEY'), url: 'https://api.openai.com/v1/models', name: 'OpenAI' }
        : providerId === 'grok'
        ? {
            key: getEnvValue('XAI_API_KEY') ?? getEnvValue('GROK_API_KEY'),
            url: 'https://api.x.ai/v1/models',
            name: 'Grok (xAI)',
          }
        : providerId === 'groq'
        ? { key: getEnvValue('GROQ_API_KEY'), url: 'https://api.groq.com/openai/v1/models', name: 'Groq' }
        : providerId === 'cloudflare'
        ? (() => {
            const cfg = resolveCloudflareConfig();
            return {
              key: cfg?.apiToken ?? null,
              // OpenAI-compatible models list under the Workers AI base URL;
              // not separately verified in FREE_PROVIDERS.md — a non-200 here
              // shows as Failed, it never blocks generation.
              url: cfg
                ? `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfg.accountId)}/ai/v1/models`
                : '',
              name: 'Cloudflare Workers AI',
            };
          })()
        : providerId === 'sambanova'
        ? { key: getEnvValue('SAMBANOVA_API_KEY'), url: 'https://api.sambanova.ai/v1/models', name: 'SambaNova' }
        : {
            key: getEnvValue('OPENROUTER_API_KEY'),
            url: 'https://openrouter.ai/api/v1/models',
            name: 'OpenRouter',
          };

    if (!cfg.key) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Not connected yet',
        detail: `${cfg.name} key is not set in server environment. Multi-LLM chain skips cleanly to the next provider.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    const t0 = Date.now();
    try {
      const resp = await fetch(cfg.url, {
        headers: { Authorization: `Bearer ${cfg.key}` },
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - t0;
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Failed',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `${cfg.name} API verified live (HTTP 200) in ${latencyMs}ms.`
          : `${cfg.name} API returned HTTP ${resp.status} — check key or balance.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `${cfg.name} probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'freesound') {
    const key = getEnvValue('FREESOUND_API_KEY');
    if (!key) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Needs key',
        detail: 'Needs key: FREESOUND_API_KEY is not set in local server .env (get a free key at freesound.org/apiv2/apply).',
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    const t0 = Date.now();
    try {
      const resp = await fetch(
        `https://freesound.org/apiv2/search/text/?query=whoosh&fields=id,name,license&page_size=1&token=${encodeURIComponent(key)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      const latencyMs = Date.now() - t0;
      const body = resp.ok
        ? ((await resp.json().catch(() => ({}))) as { count?: number })
        : null;
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Unavailable',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `FreeSound APIv2 verified (HTTP 200) in ${latencyMs}ms · ${typeof body?.count === 'number' ? `${body.count.toLocaleString()} matches` : 'search active'}.`
          : `FreeSound APIv2 returned HTTP ${resp.status}. Verify FREESOUND_API_KEY.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Unavailable',
        latencyMs: Date.now() - t0,
        detail: `FreeSound probe failed: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'pixabay_music') {
    const t0 = Date.now();
    try {
      const resp = await fetch('https://pixabay.com/music/', {
        headers: { 'User-Agent': 'Mozilla/5.0 creator-studio-local/1.0' },
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - t0;
      const reachable = resp.status >= 200 && resp.status < 400;
      const result: ProviderProbeResult = {
        ...template,
        status: reachable ? 'Fallback' : 'Unavailable',
        httpStatus: resp.status,
        latencyMs,
        detail: reachable
          ? `Pixabay Music web page reachable (HTTP ${resp.status}, ${latencyMs}ms). Marked [Fallback] because Pixabay's REST API only exposes images & video, not music.`
          : `Pixabay Music web probe returned HTTP ${resp.status} (${latencyMs}ms).`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Unavailable',
        latencyMs: Date.now() - t0,
        detail: `Pixabay Music reachability probe failed: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'imgflip') {
    const t0 = Date.now();
    try {
      const resp = await fetch('https://api.imgflip.com/get_memes', {
        headers: { 'User-Agent': 'creator-studio-local/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - t0;
      const data = resp.ok
        ? ((await resp.json().catch(() => ({}))) as { success?: boolean; data?: { memes?: unknown[] } })
        : null;
      const memeCount = Array.isArray(data?.data?.memes) ? data!.data!.memes.length : 0;
      const ok = resp.ok && Boolean(data?.success);
      const result: ProviderProbeResult = {
        ...template,
        status: ok ? 'Working' : 'Unavailable',
        httpStatus: resp.status,
        latencyMs,
        detail: ok
          ? `Imgflip public API live (HTTP ${resp.status}) in ${latencyMs}ms · ${memeCount} viral meme templates indexed.`
          : `Imgflip API returned HTTP ${resp.status}.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Unavailable',
        latencyMs: Date.now() - t0,
        detail: `Imgflip probe failed: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'edge-tts') {
    const installed = isEdgeTtsInstalled();
    const result: ProviderProbeResult = {
      ...template,
      status: installed ? 'Working' : 'Unavailable',
      detail: installed
        ? 'edge-tts binary verified locally.'
        : 'Unavailable: edge-tts is not installed in AI Studio preview container (available on local desktop).',
      checkedAt,
    };
    providerProbeCache.set(providerId, result);
    return result;
  }

  if (providerId === 'piper') {
    const installed = isPiperInstalled();
    const result: ProviderProbeResult = {
      ...template,
      status: installed ? 'Working' : 'Unavailable',
      detail: installed
        ? 'Piper TTS binary verified locally.'
        : 'Unavailable: Piper TTS is not installed in AI Studio preview container (available on local desktop).',
      checkedAt,
    };
    providerProbeCache.set(providerId, result);
    return result;
  }

  if (providerId === 'instagram') {
    const token = getEnvValue('INSTAGRAM_ACCESS_TOKEN');
    if (!token) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Not connected yet',
        detail:
          'INSTAGRAM_ACCESS_TOKEN is not set. Stage 1 remains manual handover + manual Results entry (zero auto-publishing).',
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    const t0 = Date.now();
    try {
      const resp = await fetch(
        `https://graph.instagram.com/v26.0/me?fields=id,username&access_token=${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      const latencyMs = Date.now() - t0;
      const body = (await resp.json().catch(() => ({}))) as { username?: string; error?: { message?: string } };
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Failed',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `Connected read-only to Instagram Graph v26.0 (@${body.username || 'unknown'}) in ${latencyMs}ms. Auto-publish remains OFF.`
          : `Instagram Graph v26.0 returned HTTP ${resp.status}: ${body.error?.message || 'invalid or expired token'}.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Instagram Graph probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'youtube') {
    const apiKey = resolveYouTubeApiKey();
    const clientId = getEnvValue('YOUTUBE_CLIENT_ID');
    if (!apiKey && !clientId) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Not connected yet',
        detail:
          'YOUTUBE_API_KEY / YOUTUBE_CLIENT_ID not set. Studio still generates full manual YouTube Shorts handover copy.',
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    if (!apiKey && clientId) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Not connected yet',
        detail:
          'YOUTUBE_CLIENT_ID is present, but no OAuth token or YOUTUBE_API_KEY is available to verify live YouTube Data API v3 access.',
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    const t0 = Date.now();
    try {
      const resp = await fetch(
        `https://www.googleapis.com/youtube/v3/videoCategories?part=snippet&regionCode=IN&key=${encodeURIComponent(apiKey!)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      const latencyMs = Date.now() - t0;
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Failed',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `YouTube Data API v3 read-only probe succeeded (HTTP 200) in ${latencyMs}ms. Auto-publish remains OFF.`
          : `YouTube Data API v3 returned HTTP ${resp.status}.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `YouTube probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'google-drive') {
    const token = getEnvValue('GOOGLE_DRIVE_ACCESS_TOKEN');
    if (!token) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Not connected yet',
        detail:
          'GOOGLE_DRIVE_ACCESS_TOKEN is not set. Local creator storage (data/creators/<id>/) is active instead.',
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    const t0 = Date.now();
    try {
      const resp = await fetch('https://www.googleapis.com/drive/v3/about?fields=user', {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - t0;
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Failed',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `Google Drive API verified (HTTP 200) in ${latencyMs}ms.`
          : `Google Drive API returned HTTP ${resp.status}.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Google Drive probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'buffer') {
    const token = getEnvValue('BUFFER_ACCESS_TOKEN');
    if (!token) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Not connected yet',
        detail:
          'Not connected — add your own Buffer key (BUFFER_ACCESS_TOKEN) in Setup to enable auto-scheduling. Manual handover scheduling works locally without it.',
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    const t0 = Date.now();
    try {
      const resp = await fetch(
        `https://api.bufferapp.com/1/user.json?access_token=${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      const latencyMs = Date.now() - t0;
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Failed',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `Buffer API verified (HTTP 200) in ${latencyMs}ms.`
          : `Buffer API returned HTTP ${resp.status}. Manual handover scheduling remains active.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Buffer probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'cardboard') {
    const token = getEnvValue('CARDBOARD_ACCESS_TOKEN') ?? getEnvValue('CARDBOARD_OAUTH_TOKEN');
    if (!token) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Not connected yet',
        detail:
          'Not connected — sign in at cardboard.ai (requires OAuth sign-in for https://mcp.cardboard.ai/mcp). Built-in FFmpeg handles all edits.',
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    const t0 = Date.now();
    try {
      const resp = await fetch('https://mcp.cardboard.ai/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - t0;
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Failed',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `Cardboard MCP verified (HTTP ${resp.status}) in ${latencyMs}ms.`
          : `Cardboard MCP returned HTTP ${resp.status}. Not connected — sign in at cardboard.ai; built-in FFmpeg remains active.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Cardboard MCP probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'descript') {
    const token = getEnvValue('DESCRIPT_API_TOKEN') ?? getEnvValue('DESCRIPT_OAUTH_TOKEN');
    if (!token) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Not connected yet',
        detail:
          "Not connected — sign in / add API key. No live call made. Fallback: ProofCut's built-in script step + FFmpeg.",
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    const t0 = Date.now();
    try {
      const resp = await fetch('https://descriptapi.com/v1/status', {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - t0;
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Failed',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `Descript API verified (HTTP ${resp.status}) in ${latencyMs}ms.`
          : `Descript API returned HTTP ${resp.status}. Not connected — sign in / add API key.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Descript API probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'google-docs') {
    const token = getEnvValue('GOOGLE_DOCS_ACCESS_TOKEN');
    if (!token) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Not connected yet',
        detail:
          "Not connected — sign in with Google (requires documents.readonly scope). No live call made. Fallback: ProofCut's built-in script step.",
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    const t0 = Date.now();
    try {
      const resp = await fetch('https://www.googleapis.com/oauth2/v1/tokeninfo?access_token=' + encodeURIComponent(token), {
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - t0;
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Failed',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `Google Docs OAuth token verified (HTTP 200) in ${latencyMs}ms.`
          : `Google Docs token check returned HTTP ${resp.status}. Not connected — sign in with Google.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Google Docs probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  if (providerId === 'notion') {
    const token = getEnvValue('NOTION_API_KEY') ?? getEnvValue('NOTION_TOKEN');
    if (!token) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Not connected yet',
        detail:
          "Not connected — add Notion integration (Bearer token + Notion-Version header). No live call made. Fallback: ProofCut's built-in script step.",
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
    const t0 = Date.now();
    try {
      const resp = await fetch('https://api.notion.com/v1/users/me', {
        headers: {
          Authorization: `Bearer ${token}`,
          'Notion-Version': '2026-12-01',
        },
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - t0;
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Failed',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `Notion API verified (HTTP 200) in ${latencyMs}ms.`
          : `Notion API returned HTTP ${resp.status}. Not connected — add Notion integration.`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Notion API probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    }
  }

  return template;
}

export function setCachedProviderProbe(result: ProviderProbeResult): void {
  providerProbeCache.set(result.id, result);
}
