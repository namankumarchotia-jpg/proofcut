import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import {
  detectBpmFromPcm16,
  isSafeOpenverseAudioUrl,
  type BpmDetectionResult,
} from '../src/lib/audioProcessing';
import type {
  GeminiKeySource,
  OpenverseTrackResult,
  ProviderProbeResult,
} from '../src/types/studio';
import { probeGeminiConnection } from './geminiPipeline';
import { resolveYouTubeApiKey } from './multiLlm';
import { checkElevenLabsBalanceBeforeRun, isEdgeTtsInstalled } from './voiceChain';

const MAX_AUDIO_DOWNLOAD_BYTES = 8 * 1024 * 1024; // 8 MB safety limit
const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');

const providerProbeCache = new Map<string, ProviderProbeResult>();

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
 * Real Openverse API search strictly limited to commercial-safe CC0 / CC-BY human tracks.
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
  url.searchParams.set('license', 'cc0,by');
  url.searchParams.set('license_type', 'commercial');
  url.searchParams.set('page_size', '15');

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
  const tracks: OpenverseTrackResult[] = [];

  for (const item of results) {
    const lic = (item.license || '').toLowerCase();
    // Strictly allow commercial CC0 or CC-BY only (never NC non-commercial)
    if (lic !== 'cc0' && lic !== 'by') continue;
    if (!item.url || !isSafeOpenverseAudioUrl(item.url)) continue;

    const durSec =
      typeof item.duration === 'number' && item.duration > 0
        ? Math.round((item.duration / 1000) * 10) / 10
        : 0;
    // Skip tiny sound effects (< 6s) or giant podcasts (> 420s)
    if (durSec > 0 && (durSec < 6 || durSec > 420)) continue;

    const licenceLabel =
      lic === 'cc0'
        ? `CC0 ${item.license_version || '1.0'} (Public Domain · Commercial OK)`
        : `CC-BY ${item.license_version || '4.0'} (Commercial OK · Credit Required)`;

    tracks.push({
      id: item.id || `ov-${tracks.length}`,
      title: (item.title || 'Untitled Openverse Track').trim().slice(0, 120),
      creator: (item.creator || 'Unknown creator — check source page').trim().slice(0, 80),
      licence: licenceLabel,
      licenceUrl:
        item.license_url ||
        (lic === 'cc0'
          ? 'https://creativecommons.org/publicdomain/zero/1.0/'
          : 'https://creativecommons.org/licenses/by/4.0/'),
      sourcePageUrl: item.foreign_landing_url || item.url,
      audioUrl: item.url,
      durationSec: durSec,
      tags: (item.tags ?? [])
        .map((t) => (t.name || '').trim())
        .filter(Boolean)
        .slice(0, 5),
      mood: moodKey,
    });

    if (tracks.length >= 8) break;
  }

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
  const openaiVal = getEnvValue('OPENAI_API_KEY');
  const grokVal = getEnvValue('XAI_API_KEY') ?? getEnvValue('GROK_API_KEY');
  const openrouterVal = getEnvValue('OPENROUTER_API_KEY');
  const anthropicVal = getEnvValue('ANTHROPIC_API_KEY');
  const edgeInstalled = isEdgeTtsInstalled();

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
      name: 'Openverse CC0 / CC-BY Audio (Free Commercial Music)',
      category: 'music',
      status: providerProbeCache.get('openverse')?.status ?? 'Not connected yet',
      envVar: 'None required (free public API)',
      configured: true,
      maskedKey: 'No key needed (public CC0/CC-BY)',
      commercialNote: 'Strictly filters commercial-allowed CC0 & CC-BY tracks with creator credit & source page link. Zero synthetic synth loops.',
      detail:
        providerProbeCache.get('openverse')?.detail ??
        'Free public music search ready. Click Test to verify live Openverse API reachability and match count.',
      httpStatus: providerProbeCache.get('openverse')?.httpStatus,
      latencyMs: providerProbeCache.get('openverse')?.latencyMs,
      checkedAt: providerProbeCache.get('openverse')?.checkedAt ?? now,
    },
    {
      id: 'pexels',
      name: 'Pexels Stock Footage & Photos API',
      category: 'stock',
      status: pexelsVal ? (providerProbeCache.get('pexels')?.status ?? 'Not connected yet') : 'Not set — intentionally skipped',
      envVar: 'PEXELS_API_KEY',
      configured: Boolean(pexelsVal),
      maskedKey: pexelsVal ? maskEnvKey(pexelsVal) : 'Not set — intentionally skipped',
      commercialNote: 'Intentionally skipped (stock covered by Openverse and Pixabay; Pexels key not needed). Creator-owned material is always Priority #1.',
      detail:
        providerProbeCache.get('pexels')?.detail ??
        (pexelsVal
          ? 'PEXELS_API_KEY detected locally. Click Test to verify live API access.'
          : 'Not set — intentionally skipped. Stock B-roll is fully covered by Openverse and Pixabay.'),
      httpStatus: providerProbeCache.get('pexels')?.httpStatus,
      latencyMs: providerProbeCache.get('pexels')?.latencyMs,
      checkedAt: providerProbeCache.get('pexels')?.checkedAt ?? now,
    },
    {
      id: 'pixabay',
      name: 'Pixabay Stock Media API (Images & Video Only)',
      category: 'stock',
      status: pixabayVal ? (providerProbeCache.get('pixabay')?.status ?? 'Not connected yet') : 'Not connected yet',
      envVar: 'PIXABAY_API_KEY',
      configured: Boolean(pixabayVal),
      maskedKey: maskEnvKey(pixabayVal ?? undefined),
      commercialNote: 'Images & video only (not music). Pixabay terms mandate 24-hour local search result caching.',
      detail:
        providerProbeCache.get('pixabay')?.detail ??
        (pixabayVal
          ? 'PIXABAY_API_KEY detected locally. Click Test to verify live API access.'
          : 'Not connected yet. Set PIXABAY_API_KEY in local .env if you want Pixabay image/video search.'),
      httpStatus: providerProbeCache.get('pixabay')?.httpStatus,
      latencyMs: providerProbeCache.get('pixabay')?.latencyMs,
      checkedAt: providerProbeCache.get('pixabay')?.checkedAt ?? now,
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
      id: 'openai',
      name: 'OpenAI (Multi-LLM Fallback #2 · gpt-4o-mini Text & Vision)',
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
      name: 'Grok / xAI (Multi-LLM Fallback #3 · grok-3-mini)',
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
      id: 'openrouter',
      name: 'OpenRouter Free Models (Multi-LLM Fallback #4 · Llama/Gemma Free)',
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
      id: 'anthropic',
      name: 'Anthropic Claude API',
      category: 'llm',
      status: anthropicVal ? (providerProbeCache.get('anthropic')?.status ?? 'Not connected yet') : 'Not set — intentionally skipped',
      envVar: 'ANTHROPIC_API_KEY',
      configured: Boolean(anthropicVal),
      maskedKey: anthropicVal ? maskEnvKey(anthropicVal) : 'Not set — intentionally skipped',
      commercialNote: 'Intentionally skipped (paid model; not in multi-LLM council: Gemini → OpenAI → Grok → OpenRouter).',
      detail:
        providerProbeCache.get('anthropic')?.detail ??
        (anthropicVal
          ? 'ANTHROPIC_API_KEY detected locally. Click Test to verify live API access.'
          : 'Not set — intentionally skipped. Anthropic is paid and not in the multi-LLM council (Gemini → OpenAI → Grok → OpenRouter).'),
      httpStatus: providerProbeCache.get('anthropic')?.httpStatus,
      latencyMs: providerProbeCache.get('anthropic')?.latencyMs,
      checkedAt: providerProbeCache.get('anthropic')?.checkedAt ?? now,
    },
    {
      id: 'edge-tts',
      name: 'edge-tts (Free Local Voiceover Fallback)',
      category: 'voice',
      status: edgeInstalled ? 'Working' : 'Not connected yet',
      envVar: 'Local CLI (no API key needed)',
      configured: edgeInstalled,
      maskedKey: edgeInstalled ? 'Installed locally' : 'Not installed in AI Studio preview',
      commercialNote: 'Free fallback voiceover path when ElevenLabs Paid and Gemini TTS are unavailable.',
      detail: edgeInstalled
        ? 'edge-tts CLI detected locally and ready as free fallback.'
        : 'Not installed in this AI Studio cloud preview container (install edge-tts locally on desktop). Gemini TTS is active.',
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
      const search = await searchOpenverseTracks({ mood: 'cinematic' });
      const result: ProviderProbeResult = {
        ...template,
        status: 'Working',
        detail: `Live Openverse CC0/CC-BY search succeeded in ${search.latencyMs}ms (${search.totalMatches} matches, ${search.tracks.length} commercial tracks returned).`,
        httpStatus: 200,
        latencyMs: search.latencyMs,
        checkedAt,
      };
      providerProbeCache.set(providerId, result);
      return result;
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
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
      detail: 'ANTHROPIC_API_KEY is intentionally skipped (paid model; not in multi-LLM council: Gemini → OpenAI → Grok → OpenRouter).',
      checkedAt,
    };
    providerProbeCache.set(providerId, result);
    return result;
  }

  if (providerId === 'pexels') {
    const result: ProviderProbeResult = {
      ...template,
      status: 'Not set — intentionally skipped',
      detail: 'PEXELS_API_KEY is intentionally skipped (covered by Openverse and Pixabay).',
      checkedAt,
    };
    providerProbeCache.set(providerId, result);
    return result;
  }

  if (providerId === 'pixabay') {
    const key = getEnvValue('PIXABAY_API_KEY');
    if (!key) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Not connected yet',
        detail: 'PIXABAY_API_KEY is not set in local server .env. Not connected yet (24h caching required when enabled).',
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
        status: resp.ok ? 'Working' : 'Failed',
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
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Pixabay probe error: ${err instanceof Error ? err.message : 'network error'}`,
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

  if (providerId === 'openai' || providerId === 'grok' || providerId === 'openrouter') {
    const cfg =
      providerId === 'openai'
        ? { key: getEnvValue('OPENAI_API_KEY'), url: 'https://api.openai.com/v1/models', name: 'OpenAI' }
        : providerId === 'grok'
        ? {
            key: getEnvValue('XAI_API_KEY') ?? getEnvValue('GROK_API_KEY'),
            url: 'https://api.x.ai/v1/models',
            name: 'Grok (xAI)',
          }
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

  if (providerId === 'edge-tts') {
    const installed = isEdgeTtsInstalled();
    const result: ProviderProbeResult = {
      ...template,
      status: installed ? 'Working' : 'Not connected yet',
      detail: installed
        ? 'edge-tts binary verified locally.'
        : 'edge-tts is not installed in AI Studio preview container (available on local desktop).',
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
