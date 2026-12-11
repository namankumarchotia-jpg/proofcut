/**
 * Setup status checks (extracted verbatim from server.ts, monolith split
 * start): local runtime/tool probes and static integration presence
 * checks behind GET /api/setup/status, POST /api/setup/test and the
 * cross-check route. Behaviour identical — same probes, same copy, same
 * env names read (presence only, never values returned).
 */
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import type { SetupServiceCheck } from '../src/types/studio';

function safeExecFirstLine(cmd: string): string | null {
  try {
    return execSync(cmd, { encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'pipe'] })
      .trim()
      .split('\n')[0] || null;
  } catch {
    return null;
  }
}

export function getLocalEnvironmentChecks(): SetupServiceCheck[] {
  const checkedAt = new Date().toISOString();
  const osInfo = safeExecFirstLine('uname -srm') ?? 'Unknown OS';
  const nodeVer = safeExecFirstLine('node -v');
  const pythonVer = safeExecFirstLine('python3 --version');
  const ffmpegVer = safeExecFirstLine('ffmpeg -version');
  const mainPyExists = fs.existsSync(path.resolve(process.cwd(), 'main.py'));

  return [
    {
      id: 'local-runtime',
      name: 'Local Computer & Runtime',
      category: 'local_tool',
      status: nodeVer ? 'Working' : 'Failed',
      checkedAt,
      detail: `${osInfo} · Node ${nodeVer ?? 'missing'} · ${pythonVer ?? 'Python missing'}`,
    },
    {
      id: 'local-ffmpeg',
      name: 'FFmpeg & FFprobe Media Tools',
      category: 'local_tool',
      status: ffmpegVer ? 'Working' : 'Not connected yet',
      checkedAt,
      detail: ffmpegVer ?? 'FFmpeg not found on PATH.',
      missingRequirement: ffmpegVer ? undefined : 'Install ffmpeg to enable CLI transcoding.',
    },
    {
      id: 'legacy-python-pipeline',
      name: 'Existing Python Pipeline (main.py make --auto)',
      category: 'local_tool',
      status: mainPyExists ? 'Working' : 'Not connected yet',
      checkedAt,
      detail: mainPyExists
        ? 'Found main.py in workspace root.'
        : 'Not found in this folder. Built fresh TypeScript local agent system without pretending it is your v1/v2 Python script.',
      missingRequirement: mainPyExists ? undefined : 'Copy your local main.py into this workspace folder if you want to bridge it.',
    },
  ];
}

export function getStaticIntegrationChecks(): SetupServiceCheck[] {
  const checkedAt = new Date().toISOString();
  const hasIg = Boolean(process.env.INSTAGRAM_ACCESS_TOKEN);
  const hasYt = Boolean(process.env.YOUTUBE_CLIENT_ID);
  const hasPexels = Boolean(process.env.PEXELS_API_KEY);
  const hasPixabay = Boolean(process.env.PIXABAY_API_KEY);
  const hasEleven = Boolean(process.env.ELEVENLABS_API_KEY);
  const hasSecondProvider = Boolean(process.env.OPENAI_API_KEY);
  const hasPiper = Boolean(safeExecFirstLine('piper --help'));
  const hasEdgeTts = Boolean(safeExecFirstLine('edge-tts --version'));

  return [
    {
      id: 'second-llm-provider',
      name: 'Second AI Provider (Multi-Provider Council Cross-Check)',
      category: 'model',
      status: hasSecondProvider ? 'Working' : 'Not connected yet',
      checkedAt,
      detail: hasSecondProvider
        ? 'Secondary provider key detected.'
        : 'Only Gemini is configured (Council uses Gemini → OpenAI → Grok → OpenRouter; Anthropic is intentionally skipped).',
      missingRequirement: hasSecondProvider ? undefined : 'Optional: add OPENAI_API_KEY in local secrets for multi-provider council checks (Anthropic is intentionally skipped).',
    },
    {
      id: 'anthropic-api',
      name: 'Anthropic Claude API',
      category: 'model',
      status: 'Not set — intentionally skipped',
      checkedAt,
      detail: 'Not set — intentionally skipped (paid model; not in multi-LLM council: Gemini → OpenAI → Grok → OpenRouter).',
      missingRequirement: undefined,
    },
    {
      id: 'instagram-api',
      name: 'Instagram API with Instagram Login (Meta Graph v26.0)',
      category: 'platform',
      status: hasIg ? 'Waiting' : 'Not connected yet',
      checkedAt,
      detail: hasIg
        ? 'INSTAGRAM_ACCESS_TOKEN present — Insights sync available (note: Meta metrics lag up to 48 hours; empty data != zero).'
        : 'Not connected yet. Manual post handover + manual result entry are active instead. Never auto-posts.',
      missingRequirement: hasIg
        ? undefined
        : 'Needs Public Creator IG account, Meta Developer App, instagram_business_basic + instagram_business_manage_insights, and INSTAGRAM_ACCESS_TOKEN.',
    },
    {
      id: 'google-chat-oauth',
      name: 'Google Chat API (Optional — Workspace Team Review)',
      category: 'platform',
      status: 'Optional / Not connected',
      optional: true,
      checkedAt,
      detail:
        'Optional integration — not connected. Requires a Business or Enterprise Google Workspace account (does not work on consumer @gmail.com) and is not needed for Setup, Reel generation, or manual handover. Connect optionally in the Google Chat card below if your team uses Google Workspace.',
    },
    {
      id: 'youtube-api',
      name: 'YouTube Data API v3 (Shorts Handover)',
      category: 'platform',
      status: hasYt ? 'Waiting' : 'Not connected yet',
      checkedAt,
      detail: hasYt
        ? 'YOUTUBE_CLIENT_ID present.'
        : 'Not connected yet. Studio generates complete YouTube Shorts title, description, and Altered/Synthetic disclosure answer for manual upload.',
      missingRequirement: hasYt ? undefined : 'Optional after Instagram works: Google Cloud OAuth credentials for YouTube Data API v3.',
    },
    {
      id: 'pexels-api',
      name: 'Pexels Stock Footage API',
      category: 'media',
      status: process.env.PEXELS_API_KEY?.trim() ? 'Waiting' : 'Needs key',
      checkedAt,
      detail: process.env.PEXELS_API_KEY?.trim()
        ? 'PEXELS_API_KEY configured locally. Click Test to verify live Pexels API access.'
        : 'Free API tier — needs PEXELS_API_KEY in server env. Openverse & Pixabay handle stock media without it.',
      missingRequirement: process.env.PEXELS_API_KEY?.trim() ? undefined : 'Optional free key: set PEXELS_API_KEY in server .env.',
    },
    {
      id: 'pixabay-api',
      name: 'Pixabay Stock Media API (Images & Video Only)',
      category: 'media',
      status: hasPixabay ? 'Waiting' : 'Not connected yet',
      checkedAt,
      detail: hasPixabay
        ? 'PIXABAY_API_KEY configured (24-hour local search cache required by Pixabay terms).'
        : 'Not connected yet. Note: Pixabay API covers images/videos, not music, and mandates 24-hour search result caching.',
      missingRequirement: hasPixabay ? undefined : 'Optional: set PIXABAY_API_KEY.',
    },
    {
      id: 'local-piper-tts',
      name: 'Piper Local Neural TTS',
      category: 'local_tool',
      status: hasPiper ? 'Working' : 'Unavailable',
      checkedAt,
      detail: hasPiper
        ? 'Piper TTS detected locally.'
        : 'Unavailable in AI Studio cloud preview container — offline desktop fallback. Gemini TTS handles narration.',
    },
    {
      id: 'local-edge-tts',
      name: 'edge-tts Voiceover Fallback',
      category: 'local_tool',
      status: hasEdgeTts ? 'Working' : 'Unavailable',
      checkedAt,
      detail: hasEdgeTts
        ? 'edge-tts CLI detected locally.'
        : 'Unavailable in AI Studio cloud preview container — desktop CLI fallback. Gemini TTS handles narration.',
    },
    {
      id: 'elevenlabs-api',
      name: 'ElevenLabs Voice API',
      category: 'media',
      status: hasEleven ? 'Waiting' : 'Not connected yet',
      checkedAt,
      detail: hasEleven
        ? 'ELEVENLABS_API_KEY configured (verify paid commercial plan and use Infinity voice IDs; legacy Default voices expire 31 Dec 2026).'
        : 'Not connected yet. Warning: Free plan is strictly non-commercial, blocks Voice Library via API, and legacy Default voices expire 31 Dec 2026.',
      missingRequirement: hasEleven ? undefined : 'Optional paid tier key if you want commercial non-Gemini voices (never clone real people).',
    },
  ];
}
