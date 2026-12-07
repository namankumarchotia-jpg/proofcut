import fs from 'fs';
import { execFileSync } from 'child_process';
import type { EngineRegistrySnapshot } from '../src/types/studio';
import { buildEngineRegistrySnapshot } from '../src/lib/engineRegistry';
import { isEdgeTtsInstalled } from './voiceChain';

function probeBinaryFirstLine(bin: string, args: string[]): string | null {
  try {
    const out = execFileSync(bin, args, {
      encoding: 'utf8',
      timeout: 2500,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    return out.split('\n')[0] || null;
  } catch {
    return null;
  }
}

function probePythonModule(modName: string): boolean {
  try {
    execFileSync('python3', ['-c', `import ${modName}`], {
      timeout: 2500,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return true;
  } catch {
    return false;
  }
}

function probeFfmpegFilters(required: string[]): string[] {
  try {
    const out = execFileSync('ffmpeg', ['-filters'], {
      encoding: 'utf8',
      timeout: 3000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return required.filter((filterName) => new RegExp(`\\b${filterName}\\b`).test(out));
  } catch {
    return [];
  }
}

function detectDesktopAppPaths(candidates: string[]): boolean {
  return candidates.some((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  });
}

let cachedRegistry: { ts: number; data: EngineRegistrySnapshot } | null = null;
const CACHE_TTL_MS = 30_000;

export function getLiveEngineRegistry(forceRefresh = false): EngineRegistrySnapshot {
  if (!forceRefresh && cachedRegistry && Date.now() - cachedRegistry.ts < CACHE_TTL_MS) {
    return cachedRegistry.data;
  }

  const isAiStudioPreview = Boolean(
    process.env.GOOGLE_RUNTIME ||
      process.env.K_SERVICE ||
      (process.env.APP_URL && process.env.APP_URL.includes('run.app'))
  );

  const ffmpegVersion = probeBinaryFirstLine('ffmpeg', ['-version']);
  const ffprobeVersion = probeBinaryFirstLine('ffprobe', ['-version']);
  const python3Version = probeBinaryFirstLine('python3', ['--version']);
  const ytDlpVersion = probeBinaryFirstLine('yt-dlp', ['--version']);
  const galleryDlVersion = probeBinaryFirstLine('gallery-dl', ['--version']);
  const curlVersion = probeBinaryFirstLine('curl', ['--version']);
  const edgeTtsAvailable = isEdgeTtsInstalled();
  const fasterWhisperAvailable = probePythonModule('faster_whisper');
  const openCvYuNetAvailable = probePythonModule('cv2');
  const numpyAvailable = probePythonModule('numpy');
  const autoclipAvailable =
    Boolean(probeBinaryFirstLine('autoclip', ['--version'])) || probePythonModule('autoclip');
  const postizAvailable =
    Boolean(probeBinaryFirstLine('postiz', ['--version'])) || Boolean(process.env.POSTIZ_API_KEY?.trim());
  const librosaAvailable = probePythonModule('librosa');
  const piperAvailable =
    Boolean(probeBinaryFirstLine('piper', ['--help'])) || probePythonModule('piper');
  const ffmpegActiveFilters = probeFfmpegFilters(['xfade', 'zoompan', 'ass', 'loudnorm']);
  const blenderAvailable = Boolean(probeBinaryFirstLine('blender', ['--version']));
  const pixelfxAvailable = probePythonModule('pixelfx');
  const remotionAvailable = Boolean(probeBinaryFirstLine('remotion', ['--version']));
  const manimAvailable = Boolean(probeBinaryFirstLine('manim', ['--version']));
  const hyperframesAvailable = Boolean(probeBinaryFirstLine('hyperframes', ['--version']));
  const zylcutMcpAvailable = Boolean(probeBinaryFirstLine('zylcut-mcp', ['--version']));
  const chatcutDesktopAvailable = detectDesktopAppPaths([
    '/Applications/ChatCut.app',
    '/usr/local/bin/chatcut',
  ]);
  const capcutDetected = detectDesktopAppPaths([
    '/Applications/CapCut.app',
    '/usr/bin/capcut',
  ]);
  const davinciDetected = detectDesktopAppPaths([
    '/Applications/DaVinci Resolve/DaVinci Resolve.app',
    '/opt/resolve/bin/resolve',
  ]);

  const cardboardConnected = Boolean(
    process.env.CARDBOARD_ACCESS_TOKEN?.trim() ||
      process.env.CARDBOARD_OAUTH_TOKEN?.trim()
  );
  const descriptConnected = Boolean(
    process.env.DESCRIPT_API_TOKEN?.trim() ||
      process.env.DESCRIPT_OAUTH_TOKEN?.trim()
  );
  const googleDocsConnected = Boolean(
    process.env.GOOGLE_DOCS_ACCESS_TOKEN?.trim()
  );
  const notionConnected = Boolean(
    process.env.NOTION_API_KEY?.trim() ||
      process.env.NOTION_TOKEN?.trim()
  );

  const data = buildEngineRegistrySnapshot({
    ffmpegVersion,
    ffprobeVersion,
    python3Version,
    edgeTtsAvailable,
    fasterWhisperAvailable,
    openCvYuNetAvailable,
    numpyAvailable,
    remotionAvailable,
    manimAvailable,
    hyperframesAvailable,
    zylcutMcpAvailable,
    chatcutDesktopAvailable,
    capcutDetected,
    davinciDetected,
    cardboardConnected,
    descriptConnected,
    googleDocsConnected,
    notionConnected,
    ytDlpVersion,
    galleryDlVersion,
    curlVersion,
    autoclipAvailable,
    postizAvailable,
    librosaAvailable,
    piperAvailable,
    ffmpegActiveFilters,
    blenderAvailable,
    pixelfxAvailable,
    isAiStudioPreview,
  });

  cachedRegistry = { ts: Date.now(), data };
  return data;
}
