import fs from 'fs';
import { execFileSync } from 'child_process';
import type { EngineRegistrySnapshot } from '../src/types/studio';
import { buildEngineRegistrySnapshot } from '../src/lib/engineRegistry';
import { ownerKeyUsable, screenedOwnerText } from './ownerTextScreen';

/**
 * Batch 89 (batch88 hunt #4): probes run under ONE total budget
 * (per-probe timeout = min(cap, remaining budget), maxBuffer on
 * every exec, probes skipped unmeasured once the budget is
 * spent), forceRefresh is rate-limited, callers get a frozen
 * copy — never the shared mutable cache — env-token presence
 * reads configured-unverified (shape-checked, never
 * "connected"), preview detection is exact-host, and python
 * module / ffmpeg filter names are allowlisted constants, never
 * interpolated from input. Version first-lines are screened.
 * The API stays synchronous for existing callers; the budget
 * bounds the blocking time to TOTAL_PROBE_BUDGET_MS worst case.
 */
export const TOTAL_PROBE_BUDGET_MS = 5_000;
export const PER_PROBE_TIMEOUT_MS = 2_500;
const PROBE_MAX_BUFFER = 256 * 1024;
const CACHE_TTL_MS = 30_000;
const FORCE_REFRESH_MIN_INTERVAL_MS = 5_000;

const PYTHON_MODULES = new Set([
  'faster_whisper', 'cv2', 'numpy', 'autoclip', 'librosa',
  'piper', 'pixelfx', 'edge_tts',
]);
const FFMPEG_FILTERS = ['xfade', 'zoompan', 'ass', 'loudnorm'] as const;

interface ProbeBudget { deadlineMs: number }
function probeTimeout(budget: ProbeBudget, capMs: number): number {
  return Math.min(capMs, budget.deadlineMs - Date.now());
}

function probeBinaryFirstLine(
  budget: ProbeBudget, bin: string, args: string[],
): string | null {
  const timeout = probeTimeout(budget, PER_PROBE_TIMEOUT_MS);
  if (timeout < 50) return null;
  try {
    const out = execFileSync(bin, args, {
      encoding: 'utf8',
      timeout,
      maxBuffer: PROBE_MAX_BUFFER,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const first = out.split('\n')[0] ?? '';
    // Screened + bounded; corrupt/sensitive reads unmeasured.
    const clean = screenedOwnerText(first, 120, '');
    return clean || null;
  } catch {
    return null;
  }
}

function probePythonModule(budget: ProbeBudget, modName: string): boolean {
  // Allowlist only — the name is a code constant, never input.
  if (!PYTHON_MODULES.has(modName)) return false;
  const timeout = probeTimeout(budget, PER_PROBE_TIMEOUT_MS);
  if (timeout < 50) return false;
  try {
    execFileSync('python3', ['-c', `import ${modName}`], {
      timeout,
      maxBuffer: PROBE_MAX_BUFFER,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return true;
  } catch {
    return false;
  }
}

function probeFfmpegFilters(budget: ProbeBudget): string[] {
  const timeout = probeTimeout(budget, 3_000);
  if (timeout < 50) return [];
  try {
    const out = execFileSync('ffmpeg', ['-filters'], {
      encoding: 'utf8',
      timeout,
      maxBuffer: PROBE_MAX_BUFFER,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const present = new Set(
      out.split(/\s+/).filter((w) => /^[a-z0-9_]+$/i.test(w)));
    return FFMPEG_FILTERS.filter((f) => present.has(f));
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

/** Env presence, shape-checked. Presence is NOT connection. */
export function envConfiguredUnverified(
  env: NodeJS.ProcessEnv, names: string[],
): boolean {
  try {
    return names.some((n) => ownerKeyUsable(env[n]?.trim()));
  } catch {
    return false;
  }
}

/** AI-Studio preview by exact host suffix, never substring. */
export function isAiStudioPreviewEnv(env: NodeJS.ProcessEnv): boolean {
  try {
    if (env.GOOGLE_RUNTIME || env.K_SERVICE) return true;
    if (!env.APP_URL) return false;
    const host = new URL(env.APP_URL).hostname.toLowerCase();
    return host === 'run.app' || host.endsWith('.run.app');
  } catch {
    return false;
  }
}

const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
};

let cachedRegistry: { ts: number; data: EngineRegistrySnapshot } | null = null;

export function getLiveEngineRegistry(
  forceRefresh = false,
): EngineRegistrySnapshot {
  const now = Date.now();
  if (cachedRegistry) {
    const age = now - cachedRegistry.ts;
    // forceRefresh is rate-limited: a refresh storm reuses the
    // snapshot instead of re-running the probe set per request.
    if (age < CACHE_TTL_MS
      && (!forceRefresh || age < FORCE_REFRESH_MIN_INTERVAL_MS)) {
      return deepFreeze(structuredClone(cachedRegistry.data));
    }
  }

  const budget: ProbeBudget = { deadlineMs: Date.now() + TOTAL_PROBE_BUDGET_MS };
  const isAiStudioPreview = isAiStudioPreviewEnv(process.env);

  const ffmpegVersion = probeBinaryFirstLine(budget, 'ffmpeg', ['-version']);
  const ffprobeVersion = probeBinaryFirstLine(budget, 'ffprobe', ['-version']);
  const python3Version = probeBinaryFirstLine(budget, 'python3', ['--version']);
  const curlVersion = probeBinaryFirstLine(budget, 'curl', ['--version']);
  const edgeTtsAvailable =
    Boolean(probeBinaryFirstLine(budget, 'edge-tts', ['--version']))
    || probePythonModule(budget, 'edge_tts');
  const fasterWhisperAvailable = probePythonModule(budget, 'faster_whisper');
  const openCvYuNetAvailable = probePythonModule(budget, 'cv2');
  const numpyAvailable = probePythonModule(budget, 'numpy');
  const autoclipAvailable =
    Boolean(probeBinaryFirstLine(budget, 'autoclip', ['--version']))
    || probePythonModule(budget, 'autoclip');
  const postizAvailable =
    Boolean(probeBinaryFirstLine(budget, 'postiz', ['--version']));
  const postizConfigured = envConfiguredUnverified(
    process.env, ['POSTIZ_API_KEY']);
  const librosaAvailable = probePythonModule(budget, 'librosa');
  const piperAvailable =
    Boolean(probeBinaryFirstLine(budget, 'piper', ['--help']))
    || probePythonModule(budget, 'piper');
  const ffmpegActiveFilters = probeFfmpegFilters(budget);
  const blenderAvailable = Boolean(
    probeBinaryFirstLine(budget, 'blender', ['--version']));
  const pixelfxAvailable = probePythonModule(budget, 'pixelfx');
  const remotionAvailable = Boolean(
    probeBinaryFirstLine(budget, 'remotion', ['--version']));
  const manimAvailable = Boolean(
    probeBinaryFirstLine(budget, 'manim', ['--version']));
  const hyperframesAvailable = Boolean(
    probeBinaryFirstLine(budget, 'hyperframes', ['--version']));
  const zylcutMcpAvailable = Boolean(
    probeBinaryFirstLine(budget, 'zylcut-mcp', ['--version']));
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
    // Batch 89: env presence is configured-unverified, never connected.
    cardboardConfigured: envConfiguredUnverified(process.env,
      ['CARDBOARD_ACCESS_TOKEN', 'CARDBOARD_OAUTH_TOKEN']),
    descriptConfigured: envConfiguredUnverified(process.env,
      ['DESCRIPT_API_TOKEN', 'DESCRIPT_OAUTH_TOKEN']),
    googleDocsConfigured: envConfiguredUnverified(process.env,
      ['GOOGLE_DOCS_ACCESS_TOKEN']),
    notionConfigured: envConfiguredUnverified(process.env,
      ['NOTION_API_KEY', 'NOTION_TOKEN']),
    curlVersion,
    autoclipAvailable,
    postizAvailable,
    postizConfigured,
    librosaAvailable,
    piperAvailable,
    ffmpegActiveFilters,
    blenderAvailable,
    pixelfxAvailable,
    isAiStudioPreview,
  });

  cachedRegistry = { ts: Date.now(), data: deepFreeze(data) };
  return deepFreeze(structuredClone(cachedRegistry.data));
}
