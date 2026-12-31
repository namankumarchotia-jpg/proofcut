import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

export type YtDlpStatus = 'pending' | 'available' | 'unavailable';

export interface YtDlpBinaryState {
  status: YtDlpStatus;
  binaryPath: string | null;
  version: string | null;
  error: string | null;
  source: 'system_path' | 'cached_binary' | 'downloaded' | null;
  assetName: string | null;
  sha256: string | null;
  checkedAt: string | null;
}

export interface EnsureYtDlpOptions {
  forceRefresh?: boolean;
  binDir?: string;
  platform?: NodeJS.Platform;
  arch?: string;
  fetchImpl?: typeof fetch;
  execProbe?: (binaryPath: string) => string;
  disableDownload?: boolean;
}

const RELEASE_BASE_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download';
const DEFAULT_BIN_DIR = path.resolve(process.cwd(), 'data', 'bin');

let cachedState: YtDlpBinaryState | null = null;
let inFlightPromise: Promise<YtDlpBinaryState> | null = null;

export function resolveYtDlpAssetForHost(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): { ok: true; assetName: string } | { ok: false; reason: string } {
  if (platform === 'linux') {
    if (arch === 'x64') return { ok: true, assetName: 'yt-dlp_linux' };
    if (arch === 'arm64') return { ok: true, assetName: 'yt-dlp_linux_aarch64' };
    if (arch === 'arm') return { ok: true, assetName: 'yt-dlp_linux_armv7l' };
  } else if (platform === 'darwin') {
    if (arch === 'x64' || arch === 'arm64') return { ok: true, assetName: 'yt-dlp_macos' };
  } else if (platform === 'win32') {
    if (arch === 'x64') return { ok: true, assetName: 'yt-dlp.exe' };
    if (arch === 'ia32') return { ok: true, assetName: 'yt-dlp_x86.exe' };
    if (arch === 'arm64') return { ok: true, assetName: 'yt-dlp_arm64.exe' };
  }
  return {
    ok: false,
    reason: `Unsupported platform/architecture (${platform}/${arch}) for standalone yt-dlp release`,
  };
}

export function parseSha256Sums(sumsText: string, assetName: string): string | null {
  for (const rawLine of sumsText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = /^([a-fA-F0-9]{64})\s+[*]?(.+)$/.exec(line);
    if (!match) continue;
    const hash = match[1].toLowerCase();
    const file = match[2].trim().replace(/^\.\//, '');
    if (file === assetName || path.basename(file) === assetName) {
      return hash;
    }
  }
  return null;
}

function formatExecError(err: unknown): string {
  if (!err || typeof err !== 'object') return String(err || 'unknown execution error');
  const e = err as Error & { code?: string | number; stderr?: string | Buffer; stdout?: string | Buffer };
  const stderrText =
    typeof e.stderr === 'string'
      ? e.stderr.trim()
      : Buffer.isBuffer(e.stderr)
        ? e.stderr.toString('utf8').trim()
        : '';
  const codePart = e.code ? `[${String(e.code)}] ` : '';
  const msg = stderrText || e.message || 'execution failed';
  return `${codePart}${msg.split(/\r?\n/)[0]}`.slice(0, 240);
}

function defaultExecProbe(binaryPath: string): string {
  const out = execFileSync(binaryPath, ['--version'], {
    encoding: 'utf8',
    timeout: 10_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const version = out.trim().split(/\r?\n/)[0]?.trim();
  if (!version) {
    throw new Error('yt-dlp --version returned empty output');
  }
  return version;
}

function probeLocalExisting(options?: EnsureYtDlpOptions): YtDlpBinaryState | null {
  const platform = options?.platform ?? process.platform;
  const arch = options?.arch ?? process.arch;
  const binDir = options?.binDir ?? DEFAULT_BIN_DIR;
  const probeFn = options?.execProbe ?? defaultExecProbe;
  const now = new Date().toISOString();

  // Only inspect system PATH when testing the real host without custom binDir isolation.
  if (!options?.binDir) {
    try {
      const version = probeFn('yt-dlp');
      return {
        status: 'available',
        binaryPath: 'yt-dlp',
        version,
        error: null,
        source: 'system_path',
        assetName: 'yt-dlp',
        sha256: null,
        checkedAt: now,
      };
    } catch {
      // System PATH yt-dlp absent; fall through to cached standalone binary.
    }
  }

  const asset = resolveYtDlpAssetForHost(platform, arch);
  if (!asset.ok) return null;

  const cachedPath = path.join(binDir, asset.assetName);
  if (fs.existsSync(cachedPath)) {
    try {
      if (platform !== 'win32') {
        fs.chmodSync(cachedPath, 0o755);
      }
      const version = probeFn(cachedPath);
      return {
        status: 'available',
        binaryPath: cachedPath,
        version,
        error: null,
        source: 'cached_binary',
        assetName: asset.assetName,
        sha256: null,
        checkedAt: now,
      };
    } catch {
      // Cached binary failed probe; caller will re-acquire/verify or surface exact failure.
    }
  }
  return null;
}

async function acquireYtDlpBinary(options?: EnsureYtDlpOptions): Promise<YtDlpBinaryState> {
  const platform = options?.platform ?? process.platform;
  const arch = options?.arch ?? process.arch;
  const binDir = options?.binDir ?? DEFAULT_BIN_DIR;
  const fetchFn = options?.fetchImpl ?? globalThis.fetch;
  const probeFn = options?.execProbe ?? defaultExecProbe;
  const now = () => new Date().toISOString();

  const existing = probeLocalExisting(options);
  if (existing && (!options?.forceRefresh || existing.source === 'system_path')) {
    return existing;
  }

  const asset = resolveYtDlpAssetForHost(platform, arch);
  if (!asset.ok) {
    return {
      status: 'unavailable',
      binaryPath: null,
      version: null,
      error: asset.reason,
      source: null,
      assetName: null,
      sha256: null,
      checkedAt: now(),
    };
  }

  const { assetName } = asset;
  const targetPath = path.join(binDir, assetName);

  if (options?.disableDownload) {
    return {
      status: 'unavailable',
      binaryPath: null,
      version: null,
      error: 'yt-dlp automatic download is disabled in this environment',
      source: null,
      assetName,
      sha256: null,
      checkedAt: now(),
    };
  }

  try {
    fs.mkdirSync(binDir, { recursive: true });
    fs.accessSync(binDir, fs.constants.W_OK);
  } catch (err) {
    return {
      status: 'unavailable',
      binaryPath: null,
      version: null,
      error: `Binary cache directory is not writable (${binDir}): ${formatExecError(err)}`,
      source: null,
      assetName,
      sha256: null,
      checkedAt: now(),
    };
  }

  let expectedSha256: string | null = null;
  try {
    const sumsUrl = `${RELEASE_BASE_URL}/SHA2-256SUMS`;
    const sumsResp = await fetchFn(sumsUrl, {
      headers: { 'User-Agent': 'proofcut-yt-dlp-bootstrap/1.0' },
      redirect: 'follow',
      signal: AbortSignal.timeout(15_000),
    });
    if (!sumsResp.ok) {
      return {
        status: 'unavailable',
        binaryPath: null,
        version: null,
        error: `Failed to fetch yt-dlp SHA2-256SUMS (HTTP ${sumsResp.status})`,
        source: null,
        assetName,
        sha256: null,
        checkedAt: now(),
      };
    }
    const sumsText = await sumsResp.text();
    expectedSha256 = parseSha256Sums(sumsText, assetName);
    if (!expectedSha256) {
      return {
        status: 'unavailable',
        binaryPath: null,
        version: null,
        error: `Asset "${assetName}" missing from yt-dlp SHA2-256SUMS`,
        source: null,
        assetName,
        sha256: null,
        checkedAt: now(),
      };
    }
  } catch (err) {
    return {
      status: 'unavailable',
      binaryPath: null,
      version: null,
      error: `Network error fetching yt-dlp SHA2-256SUMS: ${formatExecError(err)}`,
      source: null,
      assetName,
      sha256: null,
      checkedAt: now(),
    };
  }

  const tmpPath = path.join(binDir, `.${assetName}.tmp-${process.pid}-${Date.now()}`);
  try {
    const binUrl = `${RELEASE_BASE_URL}/${assetName}`;
    const binResp = await fetchFn(binUrl, {
      headers: { 'User-Agent': 'proofcut-yt-dlp-bootstrap/1.0' },
      redirect: 'follow',
      signal: AbortSignal.timeout(60_000),
    });
    if (!binResp.ok) {
      return {
        status: 'unavailable',
        binaryPath: null,
        version: null,
        error: `Failed to download ${assetName} (HTTP ${binResp.status})`,
        source: null,
        assetName,
        sha256: null,
        checkedAt: now(),
      };
    }

    const buf = Buffer.from(await binResp.arrayBuffer());
    const actualSha256 = crypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
    if (actualSha256 !== expectedSha256) {
      try {
        if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
      } catch {
        // ignore cleanup error
      }
      return {
        status: 'unavailable',
        binaryPath: null,
        version: null,
        error: `SHA-256 checksum mismatch for ${assetName} (expected ${expectedSha256.slice(0, 12)}…, got ${actualSha256.slice(0, 12)}…)`,
        source: null,
        assetName,
        sha256: null,
        checkedAt: now(),
      };
    }

    fs.writeFileSync(tmpPath, buf);
    if (platform !== 'win32') {
      fs.chmodSync(tmpPath, 0o755);
    }
    fs.renameSync(tmpPath, targetPath);
    if (platform !== 'win32') {
      fs.chmodSync(targetPath, 0o755);
    }

    const version = probeFn(targetPath);
    return {
      status: 'available',
      binaryPath: targetPath,
      version,
      error: null,
      source: 'downloaded',
      assetName,
      sha256: actualSha256,
      checkedAt: now(),
    };
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    return {
      status: 'unavailable',
      binaryPath: null,
      version: null,
      error: `yt-dlp acquisition or --version probe failed: ${formatExecError(err)}`,
      source: null,
      assetName,
      sha256: null,
      checkedAt: now(),
    };
  }
}

export function getYtDlpState(): YtDlpBinaryState {
  if (cachedState) return cachedState;
  const local = probeLocalExisting();
  if (local) {
    cachedState = local;
    return local;
  }
  const asset = resolveYtDlpAssetForHost();
  return {
    status: asset.ok ? 'pending' : 'unavailable',
    binaryPath: null,
    version: null,
    error: asset.ok ? null : asset.reason,
    source: null,
    assetName: asset.ok ? asset.assetName : null,
    sha256: null,
    checkedAt: null,
  };
}

export async function ensureYtDlpBinary(options?: EnsureYtDlpOptions): Promise<YtDlpBinaryState> {
  const isCustomHarness = Boolean(
    options?.binDir ||
      options?.platform ||
      options?.arch ||
      options?.fetchImpl ||
      options?.execProbe ||
      options?.disableDownload !== undefined
  );
  if (isCustomHarness) {
    return acquireYtDlpBinary(options);
  }

  if (inFlightPromise) {
    return inFlightPromise;
  }
  if (!options?.forceRefresh && cachedState && cachedState.status !== 'pending') {
    return cachedState;
  }

  const run = acquireYtDlpBinary(options).then((state) => {
    cachedState = state;
    return state;
  });
  inFlightPromise = run;
  try {
    return await run;
  } finally {
    if (inFlightPromise === run) {
      inFlightPromise = null;
    }
  }
}

/** Test-only helper to clear cached singleton state between test cases. */
export function resetYtDlpCacheForTests(): void {
  cachedState = null;
  inFlightPromise = null;
}
