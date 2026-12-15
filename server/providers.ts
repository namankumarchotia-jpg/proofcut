import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { cloudflareConfigDetail } from '../src/lib/qualityPipeline';
import type {
  GeminiKeySource,
  ProviderProbeResult,
} from '../src/types/studio';
import { probeGeminiConnection } from './geminiPipeline';
import { resolveCloudflareConfig, resolveMetaModelApiKey, resolveYouTubeApiKey } from './multiLlm';
import { checkElevenLabsBalanceBeforeRun, isEdgeTtsInstalled } from './voiceChain';
import { applyProviderVerifications, recordProviderVerification } from './providerVerification';
import { fetchPinnedDownload } from './pinnedDownloadFetch';
import type { DnsResolver, PinnedConnector } from './dnsPin';

const providerProbeCache = new Map<string, ProviderProbeResult>();

/* Batch 85 provider-probe hardening. A cached row is health evidence
 * only when every field validates: known id, enum status, boolean
 * configured, bounded screened detail, sane checkedAt (never future),
 * bounded httpStatus/latency. Forged Working rows are refused at
 * cache time and purged on read; probe detail is screened before
 * return/cache/persist; live probes reserve a per-provider rate
 * budget before any provider call. */
const KNOWN_PROVIDER_IDS85 = new Set([
  'gemini-tts', 'openverse', 'pexels', 'pixabay', 'elevenlabs',
  'instagram', 'youtube', 'google-drive', 'meta', 'openai', 'grok',
  'groq', 'cloudflare', 'openrouter', 'anthropic', 'edge-tts',
  'piper', 'buffer', 'cardboard', 'descript', 'google-docs', 'notion',
]);
const PROVIDER_STATUSES85 = new Set([
  'Working', 'Needs key', 'Fallback', 'Unavailable',
  'Not connected yet', 'Failed', 'File import only',
  'Not set — intentionally skipped',
]);
const DIGIT_BASES85 = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits85 = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES85) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
function sensitive85(text: string): boolean {
  const folded = foldDigits85(text)
    .replace(/\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?/g, '0')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g,
      (m) => (m.split('.').every((o) => Number(o) <= 255) ? '0' : m));
  return /guarante|guar[a4]nte|clearance|rights[ -]cleared/i.test(text)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i.test(text)
    || /\b(bearer\s+\S{8,}|(api[_-]?key|password|otp|cvv)\s*[:=]\s*\S+)/i.test(text);
}
const INVISIBLE85 = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/u;
/** Bound + screen probe detail; sensitive text is withheld whole. */
function cleanDetail85(v: unknown, max = 900): string {
  if (typeof v !== 'string' || !v.trim()) return 'Provider detail withheld.';
  const text = v.replace(/\s+/g, ' ').trim().slice(0, max);
  return sensitive85(text) || INVISIBLE85.test(text)
    ? 'Provider detail withheld (sensitive text screened).'
    : text;
}
/** Getter-safe validated copy of a probe row, or null if forged/corrupt. */
function validProbeRow85(raw: unknown): ProviderProbeResult | null {
  try {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const row = {
      id: r.id, name: r.name, category: r.category, status: r.status,
      envVar: r.envVar, configured: r.configured, maskedKey: r.maskedKey,
      commercialNote: r.commercialNote, detail: r.detail,
      httpStatus: r.httpStatus, latencyMs: r.latencyMs, checkedAt: r.checkedAt,
    };
    if (typeof row.id !== 'string' || !KNOWN_PROVIDER_IDS85.has(row.id)) return null;
    if (typeof row.status !== 'string' || !PROVIDER_STATUSES85.has(row.status)) return null;
    if (typeof row.configured !== 'boolean') return null;
    if (typeof row.detail !== 'string' || !row.detail.trim()
      || row.detail.length > 900 || sensitive85(row.detail)
      || INVISIBLE85.test(row.detail)) return null;
    if (typeof row.checkedAt !== 'string') return null;
    const checkedMs = Date.parse(row.checkedAt);
    if (!Number.isFinite(checkedMs) || checkedMs < Date.parse('2020-01-01')
      || checkedMs > Date.now() + 300_000) return null;
    if (row.httpStatus !== undefined
      && (!Number.isInteger(row.httpStatus)
        || (row.httpStatus as number) < 100 || (row.httpStatus as number) > 599)) return null;
    if (row.latencyMs !== undefined
      && (typeof row.latencyMs !== 'number' || !Number.isFinite(row.latencyMs)
        || row.latencyMs < 0 || row.latencyMs > 600_000)) return null;
    for (const f of ['name', 'envVar', 'commercialNote'] as const) {
      if (typeof row[f] !== 'string' || (row[f] as string).length > 600
        || sensitive85(row[f] as string)) return null;
    }
    if (row.maskedKey !== null
      && (typeof row.maskedKey !== 'string' || row.maskedKey.length > 200
        || sensitive85(row.maskedKey))) return null;
    return row as ProviderProbeResult;
  } catch {
    return null;
  }
}
/** Live-probe rate budget: at most 3 probes/provider/minute. */
export const MAX_PROVIDER_PROBES_PER_MINUTE = 3;
const probeRate85 = new Map<string, number[]>();
export function _resetProviderProbeRateForTests(): void {
  probeRate85.clear();
}
function reserveProviderProbe85(id: string): boolean {
  const now = Date.now();
  const recent = (probeRate85.get(id) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= MAX_PROVIDER_PROBES_PER_MINUTE) {
    probeRate85.set(id, recent);
    return false;
  }
  recent.push(now);
  probeRate85.set(id, recent);
  return true;
}

/** Cache a probe and persist successful verifications across restarts.
 * Batch 85: only a validated copy is cached/persisted. */
function cacheProviderProbe(result: ProviderProbeResult): void {
  const valid = validProbeRow85(result);
  if (!valid) return;
  providerProbeCache.set(valid.id, valid);
  try { recordProviderVerification(valid); } catch { /* health memory must never break a probe */ }
}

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

export function getAllProvidersStatus(rawKeySource: GeminiKeySource = 'platform'): ProviderProbeResult[] {
  const keySource: GeminiKeySource = rawKeySource === 'user_env' ? 'user_env' : 'platform';
  // Batch 85 defence-in-depth: a forged/corrupt cached row (future
  // checkedAt, unscreened detail, bad status) is dropped, never
  // served as live health.
  for (const [id, row] of [...providerProbeCache]) {
    if (!validProbeRow85(row)) providerProbeCache.delete(id);
  }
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
  const anthropicVal = getEnvValue('ANTHROPIC_API_KEY');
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
      name: 'Openverse Images (Public API)',
      category: 'stock',
      status: providerProbeCache.get('openverse')?.status ?? 'Not connected yet',
      envVar: 'None required (free public API)',
      configured: true,
      maskedKey: 'No key needed (images + audio)',
      commercialNote:
        'Searches Openverse public images. Always records source URL and licence (or "licence unknown").',
      detail:
        providerProbeCache.get('openverse')?.detail ??
        'Free public image search ready. Click Test to verify the live Openverse Images API.',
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
      name: 'edge-tts (Microsoft online voice via local CLI — free fallback)',
      category: 'voice',
      status: edgeInstalled ? 'Working' : 'Unavailable',
      envVar: 'Local CLI to Microsoft online service (no API key needed)',
      configured: edgeInstalled,
      maskedKey: edgeInstalled ? 'CLI installed locally' : 'Not installed in AI Studio preview',
      commercialNote: 'Free fallback voiceover path when ElevenLabs Paid and Gemini TTS are unavailable. Synthesis is Microsoft\'s online Edge service, not local/offline synthesis; script text goes to that service.',
      detail: edgeInstalled
        ? 'edge-tts CLI detected locally and ready as free fallback (Microsoft online synthesis via the local CLI, not local synthesis).'
        : 'Unavailable in this AI Studio cloud preview container (install the edge-tts CLI locally on desktop; synthesis is Microsoft\'s online service). Gemini TTS is active.',
      checkedAt: now,
    },
    {
      id: 'piper',
      name: 'Piper Local Neural TTS (detected only — not in default voice chain)',
      category: 'voice',
      status: piperInstalled ? 'Working' : 'Unavailable',
      envVar: 'Local binary / Python piper-tts (no API key needed)',
      configured: piperInstalled,
      maskedKey: piperInstalled ? 'Installed locally' : 'Not installed in AI Studio preview',
      commercialNote: 'Offline open-source neural TTS binary; detection/listing only — Piper is not a default and not wired into the default voice chain. Gemini TTS handles narration in cloud preview.',
      detail: piperInstalled
        ? 'Piper TTS binary detected locally (detection only; not in the default voice chain).'
        : 'Unavailable in this AI Studio cloud preview container (not installed on host; not in the default voice chain either way). Gemini TTS is active.',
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

  return applyProviderVerifications(defaults);
}

/**
 * Runs a REAL live probe against a single provider.
 * NEVER fakes Working — returns Not connected yet if env key is missing,
 * or Failed with exact HTTP/error details if the live probe fails.
 */
export interface ProviderProbeDeps {
  /** Injectable fetch (tests). Batch 34: supplied = UNPINNED, disclosed in detail. */
  fetchImpl?: typeof fetch;
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
}

export async function probeSingleProvider(
  rawProviderId: string,
  rawKeySource: GeminiKeySource = 'platform',
  rawDeps?: ProviderProbeDeps
): Promise<ProviderProbeResult> {
  // Batch 85: unknown/garbage ids fail generic, never echoed;
  // deps are snapshotted getter-safe.
  const providerId = typeof rawProviderId === 'string' ? rawProviderId : '';
  if (!KNOWN_PROVIDER_IDS85.has(providerId)) {
    throw new Error('Unknown provider ID.');
  }
  const keySource: GeminiKeySource = rawKeySource === 'user_env' ? 'user_env' : 'platform';
  let deps: ProviderProbeDeps | undefined;
  try {
    deps = rawDeps ? {
      fetchImpl: rawDeps.fetchImpl,
      pinnedResolver: rawDeps.pinnedResolver,
      pinnedConnector: rawDeps.pinnedConnector,
    } : undefined;
  } catch {
    throw new Error('Provider probe options were corrupt/unreadable — withheld.');
  }
  if (deps?.fetchImpl !== undefined && typeof deps.fetchImpl !== 'function') {
    throw new Error('Provider probe options were corrupt/unreadable — withheld.');
  }
  // Batch 34: every direct provider probe goes through the
  // DNS-pinned download transport (redirect hops re-planned,
  // sensitive headers/query stripped cross-host, body capped).
  // Keys never enter the disclosure/detail — label + host only.
  let transportDisclosure = '';
  const probeFetch = (
    label: string,
    url: string,
    init?: { headers?: Record<string, string>; method?: 'GET' | 'POST'; body?: string }
  ) => fetchPinnedDownload(url, {
    label: `${label} provider probe`,
    headers: init?.headers,
    method: init?.method,
    body: init?.body,
    timeoutMs: 8_000,
    maxBytes: 512 * 1024,
    fetchImpl: deps?.fetchImpl,
    pinnedResolver: deps?.pinnedResolver,
    pinnedConnector: deps?.pinnedConnector,
    onDisclosure: (note) => { transportDisclosure = note; },
  });
  const finish = (result: ProviderProbeResult): ProviderProbeResult => {
    // Batch 85: every probe detail (provider error text, usernames,
    // transport notes) is bounded + screened before return/cache.
    const out: ProviderProbeResult = {
      ...result,
      detail: cleanDetail85(
        transportDisclosure ? `${result.detail} ${transportDisclosure}` : result.detail),
      httpStatus: Number.isInteger(result.httpStatus)
        && (result.httpStatus as number) >= 100 && (result.httpStatus as number) <= 599
        ? result.httpStatus : undefined,
      latencyMs: typeof result.latencyMs === 'number'
        && Number.isFinite(result.latencyMs)
        ? Math.min(600_000, Math.max(0, Math.round(result.latencyMs))) : undefined,
    };
    cacheProviderProbe(out);
    return out;
  };
  const baseList = getAllProvidersStatus(keySource);
  const template = baseList.find((p) => p.id === providerId);
  if (!template) {
    throw new Error('Unknown provider ID.');
  }
  const checkedAt = new Date().toISOString();
  // Batch 85: reserve the per-provider rate budget before any live
  // probe call. Local-only rows (anthropic/edge/piper) make no
  // provider call and are not charged. A rate-limited probe is NOT
  // re-tested and never mints Working: it returns the last known
  // row with its original checkedAt, disclosed.
  if (!['anthropic', 'edge-tts', 'piper'].includes(providerId)
    && !reserveProviderProbe85(providerId)) {
    return {
      ...template,
      detail: cleanDetail85(
        `Probe rate budget reached (${MAX_PROVIDER_PROBES_PER_MINUTE}/minute for this provider) — not re-tested, no provider call made. Last known status from ${template.checkedAt}: ${template.detail}`),
    };
  }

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
    return finish(result);
  }

  if (providerId === 'openverse') {
    const t0 = Date.now();
    try {
      const imgResp = await probeFetch('Openverse', 'https://api.openverse.org/v1/images/?q=city&page_size=1', {
        headers: { 'User-Agent': 'creator-studio-local/1.0' },
      });
      const latencyMs = Date.now() - t0;
      const imagesOk = imgResp.ok;
      const result: ProviderProbeResult = {
        ...template,
        status: imagesOk ? 'Working' : 'Failed',
        detail: imagesOk
          ? `Live Openverse Images (HTTP ${imgResp.status}) verified in ${latencyMs}ms.`
          : `Openverse Images returned HTTP ${imgResp.status}.`,
        httpStatus: imgResp.status,
        latencyMs,
        checkedAt,
      };
      return finish(result);
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Unavailable',
        detail: `Openverse live probe failed: ${err instanceof Error ? err.message : 'unreachable'}.`,
        latencyMs: Date.now() - t0,
        checkedAt,
      };
      return finish(result);
    }
  }

  if (providerId === 'anthropic') {
    const result: ProviderProbeResult = {
      ...template,
      status: 'Not set — intentionally skipped',
      detail: 'ANTHROPIC_API_KEY is intentionally skipped (paid model; not in multi-LLM council: Gemini → Meta (opt-in paid) → OpenAI → Grok → OpenRouter).',
      checkedAt,
    };
    return finish(result);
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
      return finish(result);
    }
    const t0 = Date.now();
    try {
      const resp = await probeFetch('Pexels', 'https://api.pexels.com/v1/search?query=night&per_page=1', {
        headers: { Authorization: key },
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
      return finish(result);
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Unavailable',
        latencyMs: Date.now() - t0,
        detail: `Pexels probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      return finish(result);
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
      return finish(result);
    }
    const t0 = Date.now();
    try {
      const resp = await probeFetch(
        'Pixabay',
        `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=night&per_page=3`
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
      return finish(result);
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Unavailable',
        latencyMs: Date.now() - t0,
        detail: `Pixabay probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      return finish(result);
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
    return finish(result);
  }

  if (['meta', 'openai', 'grok', 'groq', 'cloudflare', 'openrouter'].includes(providerId)) {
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
      return finish(result);
    }
    const t0 = Date.now();
    try {
      const resp = await probeFetch(cfg.name, cfg.url, {
        headers: { Authorization: `Bearer ${cfg.key}` },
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
      return finish(result);
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `${cfg.name} probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      return finish(result);
    }
  }




  if (providerId === 'edge-tts') {
    const installed = isEdgeTtsInstalled();
    const result: ProviderProbeResult = {
      ...template,
      status: installed ? 'Working' : 'Unavailable',
      detail: installed
        ? 'edge-tts CLI verified locally (synthesis is Microsoft\'s online service, not local synthesis).'
        : 'Unavailable: edge-tts CLI is not installed in AI Studio preview container (install the CLI on local desktop; synthesis is Microsoft\'s online service).',
      checkedAt,
    };
    return finish(result);
  }

  if (providerId === 'piper') {
    const installed = isPiperInstalled();
    const result: ProviderProbeResult = {
      ...template,
      status: installed ? 'Working' : 'Unavailable',
      detail: installed
        ? 'Piper TTS binary verified locally (detection only; not in the default voice chain).'
        : 'Unavailable: Piper TTS is not installed in AI Studio preview container (detection only; not in the default voice chain).',
      checkedAt,
    };
    return finish(result);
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
      return finish(result);
    }
    const t0 = Date.now();
    try {
      const resp = await probeFetch('Instagram Graph', `https://graph.instagram.com/v26.0/me?fields=id,username&access_token=${encodeURIComponent(token)}`);
      const latencyMs = Date.now() - t0;
      const body = ((): unknown => { try { return resp.json(); } catch { return {}; } })() as { username?: unknown; error?: { message?: unknown } };
      const igUsername = typeof body.username === 'string'
        && /^[A-Za-z0-9._]{1,30}$/.test(body.username)
        && !sensitive85(body.username) ? body.username : 'unknown';
      const igError = typeof body.error?.message === 'string'
        ? cleanDetail85(body.error.message, 300) : 'invalid or expired token';
      const result: ProviderProbeResult = {
        ...template,
        status: resp.ok ? 'Working' : 'Failed',
        httpStatus: resp.status,
        latencyMs,
        detail: resp.ok
          ? `Connected read-only to Instagram Graph v26.0 (@${igUsername}) in ${latencyMs}ms. Auto-publish remains OFF.`
          : `Instagram Graph v26.0 returned HTTP ${resp.status}: ${igError}.`,
        checkedAt,
      };
      return finish(result);
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Instagram Graph probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      return finish(result);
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
      return finish(result);
    }
    if (!apiKey && clientId) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Not connected yet',
        detail:
          'YOUTUBE_CLIENT_ID is present, but no OAuth token or YOUTUBE_API_KEY is available to verify live YouTube Data API v3 access.',
        checkedAt,
      };
      return finish(result);
    }
    const t0 = Date.now();
    try {
      const resp = await probeFetch('YouTube', `https://www.googleapis.com/youtube/v3/videoCategories?part=snippet&regionCode=IN&key=${encodeURIComponent(apiKey!)}`);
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
      return finish(result);
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `YouTube probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      return finish(result);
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
      return finish(result);
    }
    const t0 = Date.now();
    try {
      const resp = await probeFetch('Google Drive', 'https://www.googleapis.com/drive/v3/about?fields=user', {
        headers: { Authorization: `Bearer ${token}` },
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
      return finish(result);
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Google Drive probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      return finish(result);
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
      return finish(result);
    }
    const t0 = Date.now();
    try {
      const resp = await probeFetch('Buffer', `https://api.bufferapp.com/1/user.json?access_token=${encodeURIComponent(token)}`);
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
      return finish(result);
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Buffer probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      return finish(result);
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
      return finish(result);
    }
    const t0 = Date.now();
    try {
      const resp = await probeFetch('Cardboard MCP', 'https://mcp.cardboard.ai/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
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
      return finish(result);
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Cardboard MCP probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      return finish(result);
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
      return finish(result);
    }
    const t0 = Date.now();
    try {
      const resp = await probeFetch('Descript', 'https://descriptapi.com/v1/status', {
        headers: { Authorization: `Bearer ${token}` },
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
      return finish(result);
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Descript API probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      return finish(result);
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
      return finish(result);
    }
    const t0 = Date.now();
    try {
      const resp = await probeFetch('Google Docs', 'https://www.googleapis.com/oauth2/v1/tokeninfo?access_token=' + encodeURIComponent(token));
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
      return finish(result);
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Google Docs probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      return finish(result);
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
      return finish(result);
    }
    const t0 = Date.now();
    try {
      const resp = await probeFetch('Notion', 'https://api.notion.com/v1/users/me', {
        headers: {
          Authorization: `Bearer ${token}`,
          'Notion-Version': '2026-12-01',
        },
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
      return finish(result);
    } catch (err) {
      const result: ProviderProbeResult = {
        ...template,
        status: 'Failed',
        latencyMs: Date.now() - t0,
        detail: `Notion API probe error: ${err instanceof Error ? err.message : 'network error'}`,
        checkedAt,
      };
      return finish(result);
    }
  }

  return template;
}

export function setCachedProviderProbe(result: ProviderProbeResult): void {
  // Batch 85: validated in cacheProviderProbe; forged rows refused.
  cacheProviderProbe(result);
}
