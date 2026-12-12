/**
 * YouTube + Instagram video sourcing — lean rebuild on current main.
 *
 * History: video sourcing shipped in PR #18, was removed by PR #39
 * (2026-12-10, earlier build not good enough), and Naman asked for it back
 * on 2026-12-12. This is a fresh, small implementation that avoids the old
 * faults: no Media Sources hub, no credits ledger, no attestation flow, no
 * postinstall binary download, and YouTube is a REAL per-scene rung (never
 * searched-but-skipped).
 *
 * Honesty rules:
 * - YouTube/Instagram clips are third-party reference material: licence
 *   recorded "licence unknown", commercialAllowed always false, source URL
 *   recorded per asset. The human approval gate is the control.
 * - Instagram is pasted-URL only. There is no public search API and the
 *   app's Instagram token is invalid; nothing here pretends otherwise.
 * - yt-dlp is fetched lazily at first use into a gitignored data dir, or a
 *   system yt-dlp is used when present. When unavailable, status says so
 *   plainly ("yt-dlp not available — YouTube sourcing off").
 * - The lazily-downloaded binary is NEVER executed before its SHA-256 is
 *   verified against the official release SHA2-256SUMS. A copy already in
 *   data/bin is only run when a sidecar record from a verified download
 *   matches its current hash; otherwise it is treated as unverified,
 *   never probed, and replaced by a verified download on first use.
 *   Env-configured (PROOFCUT_YTDLP_PATH) and system-PATH binaries are the
 *   operator's own installed software and are trusted as such.
 * - TLS certificate verification is never disabled, for the binary
 *   download or for clip downloads. Where a system CA store is expected
 *   (Linux, or SSL_CERT_FILE/SSL_CERT_DIR set — e.g. an organisation
 *   proxy CA), yt-dlp is told to use it instead of its bundled certifi
 *   list; both paths verify certificates.
 * - Missing YOUTUBE_API_KEY is reported plainly, never a silent failure.
 * - All subprocess calls use argument arrays (no shell), so URLs and titles
 *   can never inject shell commands.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import type { AssetProvenance, CreatorWorkspace } from '../src/types/studio';
import { LICENCE_UNKNOWN } from '../src/lib/licenceRules';

export const MAX_VIDEO_DOWNLOAD_BYTES = 25 * 1024 * 1024; // ~25 MB cap per clip
const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
const BIN_DIR = path.resolve(process.cwd(), 'data', 'bin');

export type SpawnImpl = (
  command: string,
  args: string[],
  options?: { timeoutMs?: number }
) => Promise<{ code: number; stdout: string; stderr: string }>;

/** Default spawn: argument array, no shell, hard timeout. */
export const defaultSpawn: SpawnImpl = (command, args, options) =>
  new Promise((resolve) => {
    const child = spawn(command, args, { shell: false });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
    }, options?.timeoutMs ?? 120_000);
    child.stdout.on('data', (d) => (stdout += String(d)));
    child.stderr.on('data', (d) => (stderr += String(d)));
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: `${stderr}${err.message}` });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout, stderr });
    });
  });

// ---------------------------------------------------------------------------
// yt-dlp availability (lazy, honest)
// ---------------------------------------------------------------------------

export interface YtDlpStatus {
  available: boolean;
  path?: string;
  source?: 'env' | 'system' | 'lazy-download';
  note: string;
}

function lazyBinaryPath(
  platform: NodeJS.Platform = process.platform,
  binDir: string = BIN_DIR
): string {
  return path.join(binDir, platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
}

const YTDLP_RELEASE_BASE =
  'https://github.com/yt-dlp/yt-dlp/releases/latest/download';
const YTDLP_SUMS_ASSET = 'SHA2-256SUMS';
const MIN_YTDLP_BYTES = 1024 * 1024;
const MAX_YTDLP_BYTES = 256 * 1024 * 1024;
const MAX_SUMS_BYTES = 64 * 1024;

/**
 * Official standalone release asset for a platform/arch, or null when
 * yt-dlp publishes none (e.g. Linux armv7l ships only as a .zip, and
 * non-Linux/macOS/Windows platforms have no standalone binary). Returning
 * null refuses the lazy download instead of fetching a binary for the
 * wrong platform. Note: Linux assets are glibc builds; on musl systems
 * the verified binary will not run and ensureYtDlp says so plainly.
 */
export function releaseAssetName(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): string | null {
  if (platform === 'win32') {
    if (arch === 'x64') return 'yt-dlp.exe';
    if (arch === 'arm64') return 'yt-dlp_arm64.exe';
    if (arch === 'ia32') return 'yt-dlp_x86.exe';
    return null;
  }
  if (platform === 'darwin') {
    // Universal binary covering Intel and Apple Silicon.
    return arch === 'x64' || arch === 'arm64' ? 'yt-dlp_macos' : null;
  }
  if (platform === 'linux') {
    if (arch === 'x64') return 'yt-dlp_linux';
    if (arch === 'arm64') return 'yt-dlp_linux_aarch64';
    return null;
  }
  return null;
}

/**
 * Extracts the expected SHA-256 for one exact asset name from GNU-style
 * SHA2-256SUMS content ("<64 hex>  <filename>" per line, optional '*'
 * binary marker). Exact-name matching only: "yt-dlp_linux" must not match
 * the "yt-dlp_linux_aarch64" or "yt-dlp_linux.zip" lines. Returns null
 * when the asset is absent, malformed, or listed with conflicting hashes.
 */
export function parseSha256Sums(sumsText: string, assetName: string): string | null {
  const found = new Set<string>();
  for (const line of sumsText.split(/\r?\n/)) {
    const match = line.match(/^([0-9a-fA-F]{64})[ \t]+\*?(.+?)[ \t]*$/);
    if (!match) continue;
    const fileName = match[2].replace(/^\.\//, '');
    if (fileName === assetName) found.add(match[1].toLowerCase());
  }
  return found.size === 1 ? [...found][0] : null;
}

function sha256Hex(data: Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

async function sha256HexOfFile(filePath: string): Promise<string> {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(filePath)) {
    hash.update(chunk as Buffer);
  }
  return hash.digest('hex');
}

function hashesEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

// Sidecar record written next to the downloaded binary after a verified
// download. It is an integrity record, not a signature: it proves the
// binary on disk is still the one whose hash matched the official sums
// at download time, and its absence means "never verified here".
interface YtDlpVerifiedRecord {
  asset: string;
  sha256: string;
  verifiedAt: string;
  sumsUrl: string;
}

function verifiedRecordPath(binaryPath: string): string {
  return `${binaryPath}.verified.json`;
}

function readVerifiedRecord(binaryPath: string): YtDlpVerifiedRecord | null {
  try {
    const parsed = JSON.parse(
      fs.readFileSync(verifiedRecordPath(binaryPath), 'utf8')
    ) as Partial<YtDlpVerifiedRecord>;
    if (
      typeof parsed.asset === 'string' &&
      typeof parsed.sha256 === 'string' &&
      /^[0-9a-f]{64}$/.test(parsed.sha256)
    ) {
      return parsed as YtDlpVerifiedRecord;
    }
    return null;
  } catch {
    return null;
  }
}

function writeVerifiedRecord(binaryPath: string, record: YtDlpVerifiedRecord): void {
  // Atomic via temp file + rename in the same directory. Best-effort: if
  // this fails the binary was still verified for this run, and the next
  // run simply treats the copy as unverified and re-downloads it.
  const tmpPath = `${verifiedRecordPath(binaryPath)}.${process.pid}-${crypto
    .randomBytes(6)
    .toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmpPath, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
    fs.renameSync(tmpPath, verifiedRecordPath(binaryPath));
  } catch {
    try {
      fs.rmSync(tmpPath, { force: true });
    } catch {
      // Nothing else sensible to do; see best-effort note above.
    }
  }
}

/**
 * True only when the data/bin copy is byte-identical to the binary that
 * passed SHA-256 verification at download time (sidecar asset must also
 * match this platform's asset). Anything else — no sidecar, wrong asset,
 * hash drift, unreadable file — is unverified and must not be executed.
 */
async function isVerifiedCachedBinary(
  binaryPath: string,
  asset: string | null
): Promise<boolean> {
  if (!asset) return false;
  const record = readVerifiedRecord(binaryPath);
  if (!record || record.asset !== asset) return false;
  try {
    return hashesEqual(await sha256HexOfFile(binaryPath), record.sha256);
  } catch {
    return false;
  }
}

async function probeYtDlp(
  candidate: string,
  spawnImpl: SpawnImpl
): Promise<boolean> {
  try {
    const result = await spawnImpl(candidate, ['--version'], { timeoutMs: 15_000 });
    return result.code === 0 && /\d{4}\.\d{2}\.\d{2}/.test(result.stdout);
  } catch {
    return false;
  }
}

function unavailable(note: string): YtDlpStatus {
  return { available: false, note };
}

/**
 * Downloads the official release binary and only installs it after its
 * SHA-256 matches the official SHA2-256SUMS from the same release line.
 * Order matters: sums first (small, fail fast — a missing/unusable sums
 * file refuses before any binary bytes are fetched), then the binary,
 * hash-checked in memory, written to a non-executable temp file in the
 * target directory, re-hashed on disk, and atomically renamed into
 * place. The binary is probed (first execution) only after all of that.
 * Any failure leaves no executable unverified file behind: the temp file
 * is deleted and a pre-existing unverified copy is left untouched but
 * still never run. A new release publishing between the sums and binary
 * fetches causes a checksum mismatch and a plain refusal — retrying on
 * the next sourcing use then succeeds; it can never install unverified.
 */
async function downloadVerifiedYtDlp(params: {
  fetchImpl: typeof fetch;
  spawnImpl: SpawnImpl;
  platform: NodeJS.Platform;
  asset: string;
  binDir: string;
  cached: string;
}): Promise<YtDlpStatus> {
  const { fetchImpl, spawnImpl, platform, asset, binDir, cached } = params;
  const sumsUrl = `${YTDLP_RELEASE_BASE}/${YTDLP_SUMS_ASSET}`;
  const assetUrl = `${YTDLP_RELEASE_BASE}/${asset}`;
  const refuse = (reason: string): YtDlpStatus =>
    unavailable(
      `yt-dlp not available — ${reason} Refusing to run an unverified binary; ` +
        'YouTube/Instagram sourcing off. Install yt-dlp or set PROOFCUT_YTDLP_PATH.'
    );
  let tmpPath: string | null = null;
  try {
    const sumsRes = await fetchImpl(sumsUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(30_000),
    });
    if (!sumsRes.ok) {
      return refuse(`could not fetch the official ${YTDLP_SUMS_ASSET} (HTTP ${sumsRes.status}).`);
    }
    const sumsText = await sumsRes.text();
    if (sumsText.length > MAX_SUMS_BYTES) {
      return refuse(`the official ${YTDLP_SUMS_ASSET} response was unexpectedly large.`);
    }
    const expectedHash = parseSha256Sums(sumsText, asset);
    if (!expectedHash) {
      return refuse(
        `the official ${YTDLP_SUMS_ASSET} does not list a single SHA-256 for ${asset}.`
      );
    }

    const res = await fetchImpl(assetUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(180_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${asset}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < MIN_YTDLP_BYTES) throw new Error('downloaded file is suspiciously small');
    if (buf.length > MAX_YTDLP_BYTES) throw new Error('downloaded file is unexpectedly large');
    if (!hashesEqual(sha256Hex(buf), expectedHash)) {
      return refuse(
        `SHA-256 checksum mismatch for downloaded ${asset} against the official ${YTDLP_SUMS_ASSET}; the download was discarded.`
      );
    }

    fs.mkdirSync(binDir, { recursive: true });
    tmpPath = path.join(
      binDir,
      `.yt-dlp-download-${process.pid}-${crypto.randomBytes(6).toString('hex')}.tmp`
    );
    fs.writeFileSync(tmpPath, buf, { mode: 0o600 });
    if (!hashesEqual(await sha256HexOfFile(tmpPath), expectedHash)) {
      return refuse(
        `SHA-256 checksum mismatch for ${asset} after writing it to disk; the download was discarded.`
      );
    }
    if (platform !== 'win32') fs.chmodSync(tmpPath, 0o755);
    fs.renameSync(tmpPath, cached);
    tmpPath = null;
    writeVerifiedRecord(cached, {
      asset,
      sha256: expectedHash,
      verifiedAt: new Date().toISOString(),
      sumsUrl,
    });

    if (await probeYtDlp(cached, spawnImpl)) {
      return {
        available: true,
        path: cached,
        source: 'lazy-download',
        note: `yt-dlp downloaded on first use into data/bin (SHA-256 verified against the official ${YTDLP_SUMS_ASSET}).`,
      };
    }
    return unavailable(
      'yt-dlp was downloaded and SHA-256 verified but did not run on this machine — ' +
        'YouTube/Instagram sourcing off. Install yt-dlp or set PROOFCUT_YTDLP_PATH.'
    );
  } catch (err) {
    return unavailable(
      `yt-dlp not available (download failed: ${err instanceof Error ? err.message : 'unknown error'}) — ` +
        'YouTube/Instagram sourcing off. Install yt-dlp or set PROOFCUT_YTDLP_PATH.'
    );
  } finally {
    if (tmpPath) {
      try {
        fs.rmSync(tmpPath, { force: true });
      } catch {
        // Best-effort cleanup of a non-executable temp file.
      }
    }
  }
}

/**
 * Resolves a usable yt-dlp: env override, then system PATH, then the
 * lazily-downloaded copy in data/bin. With `allowDownload`, fetches the
 * official release binary on first use (never at install time).
 *
 * Trust policy: env/system binaries are the operator's own installed
 * software, probed as-is. The data/bin copy is only ever executed when
 * its SHA-256 still matches the verified-download sidecar record; an
 * unverified copy (including one downloaded before checksum verification
 * existed, or planted in data/bin) is never probed — with
 * `allowDownload` it is replaced by a freshly verified download, and
 * without it sourcing reports off until first sourcing use.
 * Never throws; the note explains plainly when sourcing is off.
 */
export async function ensureYtDlp(params?: {
  spawnImpl?: SpawnImpl;
  fetchImpl?: typeof fetch;
  allowDownload?: boolean;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  arch?: string;
  binDir?: string;
}): Promise<YtDlpStatus> {
  const spawnImpl = params?.spawnImpl ?? defaultSpawn;
  const env = params?.env ?? process.env;
  const platform = params?.platform ?? process.platform;
  const arch = params?.arch ?? process.arch;
  const binDir = params?.binDir ?? BIN_DIR;

  const envPath = env.PROOFCUT_YTDLP_PATH?.trim();
  if (envPath && (await probeYtDlp(envPath, spawnImpl))) {
    return { available: true, path: envPath, source: 'env', note: 'yt-dlp available (PROOFCUT_YTDLP_PATH).' };
  }
  if (await probeYtDlp('yt-dlp', spawnImpl)) {
    return { available: true, path: 'yt-dlp', source: 'system', note: 'yt-dlp available (system install).' };
  }

  const asset = releaseAssetName(platform, arch);
  const cached = lazyBinaryPath(platform, binDir);
  if (fs.existsSync(cached)) {
    if (await isVerifiedCachedBinary(cached, asset)) {
      if (await probeYtDlp(cached, spawnImpl)) {
        return {
          available: true,
          path: cached,
          source: 'lazy-download',
          note: 'yt-dlp available (downloaded copy in data/bin, SHA-256 verified).',
        };
      }
      // Genuine verified binary that will not run here (e.g. musl vs
      // glibc): re-downloading the same release cannot help.
      return unavailable(
        'yt-dlp not available — the SHA-256-verified downloaded copy in data/bin did not run ' +
          'on this machine. YouTube/Instagram sourcing off. Install yt-dlp or set PROOFCUT_YTDLP_PATH.'
      );
    }
    if (!params?.allowDownload) {
      return unavailable(
        'yt-dlp not available — a downloaded copy exists in data/bin but is not SHA-256-verified, ' +
          'so it will not be run. It is replaced with a verified copy on first sourcing use, ' +
          'or install yt-dlp / set PROOFCUT_YTDLP_PATH.'
      );
    }
    // allowDownload: fall through and replace it with a verified download.
    // It is not probed or executed in the meantime.
  }

  if (!params?.allowDownload) {
    return unavailable(
      'yt-dlp not available — YouTube/Instagram sourcing off. It downloads lazily on first sourcing use, or install yt-dlp / set PROOFCUT_YTDLP_PATH.'
    );
  }
  if (!asset) {
    return unavailable(
      `yt-dlp not available — yt-dlp publishes no standalone binary for ${platform}/${arch}, ` +
        'so there is nothing verified to download. YouTube/Instagram sourcing off. ' +
        'Install yt-dlp or set PROOFCUT_YTDLP_PATH.'
    );
  }
  return downloadVerifiedYtDlp({
    fetchImpl: params.fetchImpl ?? fetch,
    spawnImpl,
    platform,
    asset,
    binDir,
    cached,
  });
}

// ---------------------------------------------------------------------------
// URL validation
// ---------------------------------------------------------------------------

export function isYouTubeUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return (
      (u.hostname === 'www.youtube.com' || u.hostname === 'youtube.com' ||
        u.hostname === 'm.youtube.com' || u.hostname === 'youtu.be') &&
      u.protocol === 'https:'
    );
  } catch {
    return false;
  }
}

export function isInstagramReelUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return (
      (u.hostname === 'www.instagram.com' || u.hostname === 'instagram.com') &&
      u.protocol === 'https:' &&
      /^\/(reel|reels|p|tv)\/[A-Za-z0-9_-]+/.test(u.pathname)
    );
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// YouTube search (Data API v3)
// ---------------------------------------------------------------------------

export interface YouTubeCandidate {
  videoId: string;
  title: string;
  channelTitle: string;
  url: string;
}

export async function searchYouTubeCandidates(params: {
  query: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
  maxResults?: number;
}): Promise<{ candidates: YouTubeCandidate[]; note?: string }> {
  const apiKey = (params.apiKey ?? process.env.YOUTUBE_API_KEY ?? '').trim();
  if (!apiKey) {
    return {
      candidates: [],
      note: 'YOUTUBE_API_KEY is not set — YouTube search is off. Add the key in setup to enable YouTube sourcing.',
    };
  }
  const fetchImpl = params.fetchImpl ?? fetch;
  const url =
    'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video' +
    `&maxResults=${params.maxResults ?? 5}` +
    `&q=${encodeURIComponent(params.query)}&key=${encodeURIComponent(apiKey)}`;
  try {
    const res = await fetchImpl(url);
    if (!res.ok) {
      return { candidates: [], note: `YouTube search failed (HTTP ${res.status}).` };
    }
    const data = (await res.json()) as {
      items?: Array<{
        id?: { videoId?: string };
        snippet?: { title?: string; channelTitle?: string };
      }>;
    };
    const candidates = (data.items ?? [])
      .filter((item) => item.id?.videoId)
      .map((item) => ({
        videoId: item.id!.videoId!,
        title: item.snippet?.title ?? 'Untitled YouTube video',
        channelTitle: item.snippet?.channelTitle ?? 'Unknown channel',
        url: `https://www.youtube.com/watch?v=${item.id!.videoId}`,
      }));
    return { candidates };
  } catch (err) {
    return {
      candidates: [],
      note: `YouTube search failed (${err instanceof Error ? err.message : 'network error'}).`,
    };
  }
}

// ---------------------------------------------------------------------------
// Download + trim
// ---------------------------------------------------------------------------

/**
 * TLS trust selection for yt-dlp clip downloads. Certificate verification
 * is always on; this only chooses WHICH trust list verifies. yt-dlp
 * normally uses its bundled certifi list and ignores the system store,
 * which breaks behind an organisation/egress proxy whose CA is installed
 * system-wide (or pointed to by SSL_CERT_FILE/SSL_CERT_DIR). On Linux —
 * where the system CA bundle is the norm — and whenever SSL_CERT_FILE or
 * SSL_CERT_DIR is set, `--compat-options no-certifi` makes yt-dlp verify
 * against the system store (Python's default loading honours those env
 * vars) instead. Elsewhere the bundled certifi list stays, since the
 * system store location is less predictable there.
 */
function ytDlpTlsArgs(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv
): string[] {
  const customCaEnv = Boolean(env.SSL_CERT_FILE?.trim() || env.SSL_CERT_DIR?.trim());
  return platform === 'linux' || customCaEnv
    ? ['--compat-options', 'no-certifi']
    : [];
}

/**
 * yt-dlp arguments for one clip: smallest suitable mp4, 720p+ preferred,
 * capped at 1080p and ~25 MB. Pure function so tests can pin the arg array
 * (no shell anywhere near user-supplied URLs).
 */
export function buildYtDlpDownloadArgs(params: {
  url: string;
  outputTemplate: string;
  maxBytes?: number;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
}): string[] {
  const maxMb = Math.max(1, Math.round((params.maxBytes ?? MAX_VIDEO_DOWNLOAD_BYTES) / (1024 * 1024)));
  return [
    '--no-playlist',
    '--no-warnings',
    ...ytDlpTlsArgs(params.platform ?? process.platform, params.env ?? process.env),
    '--max-filesize',
    `${maxMb}M`,
    '-f',
    'bv*[height>=720][height<=1080][ext=mp4]+ba[ext=m4a]/b[height>=720][height<=1080][ext=mp4]/bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b',
    '--merge-output-format',
    'mp4',
    '-o',
    params.outputTemplate,
    params.url,
  ];
}

export async function probeDurationSec(
  filePath: string,
  spawnImpl: SpawnImpl = defaultSpawn
): Promise<number | null> {
  const result = await spawnImpl(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', filePath],
    { timeoutMs: 30_000 }
  );
  const value = parseFloat(result.stdout.trim());
  return result.code === 0 && Number.isFinite(value) && value > 0 ? value : null;
}

export interface TrimResult {
  ok: boolean;
  path: string;
  note: string;
  durationSec: number | null;
}

/**
 * Trims a clip to the scene's pacing duration. Stream-copy first (fast);
 * if the result is materially off (>0.75s), re-encodes. Never throws: on
 * any failure the whole clip is kept and the note says so.
 */
export async function trimClipToDuration(params: {
  inputPath: string;
  outputPath: string;
  durationSec: number;
  spawnImpl?: SpawnImpl;
  probeImpl?: (filePath: string) => Promise<number | null>;
}): Promise<TrimResult> {
  const spawnImpl = params.spawnImpl ?? defaultSpawn;
  const probe = params.probeImpl ?? ((f: string) => probeDurationSec(f, spawnImpl));
  const target = Math.max(0.5, params.durationSec);
  try {
    const sourceDuration = await probe(params.inputPath);
    if (sourceDuration !== null && Math.abs(sourceDuration - target) <= 0.75) {
      return {
        ok: true,
        path: params.inputPath,
        note: `Clip already matches scene pacing (${sourceDuration.toFixed(1)}s).`,
        durationSec: sourceDuration,
      };
    }
    // Stream-copy trim.
    const copy = await spawnImpl(
      'ffmpeg',
      ['-y', '-i', params.inputPath, '-t', String(target), '-c', 'copy', params.outputPath],
      { timeoutMs: 60_000 }
    );
    if (copy.code === 0 && fs.existsSync(params.outputPath) && fs.statSync(params.outputPath).size > 0) {
      const copiedDuration = await probe(params.outputPath);
      if (copiedDuration !== null && Math.abs(copiedDuration - target) <= 0.75) {
        return {
          ok: true,
          path: params.outputPath,
          note: `Trimmed to scene pacing by stream copy (${copiedDuration.toFixed(1)}s).`,
          durationSec: copiedDuration,
        };
      }
    }
    // Re-encode trim (accurate cut).
    const reencode = await spawnImpl(
      'ffmpeg',
      [
        '-y', '-i', params.inputPath, '-t', String(target),
        '-c:v', 'libx264', '-preset', 'veryfast', '-c:a', 'aac',
        params.outputPath,
      ],
      { timeoutMs: 180_000 }
    );
    if (reencode.code === 0 && fs.existsSync(params.outputPath) && fs.statSync(params.outputPath).size > 0) {
      const finalDuration = await probe(params.outputPath);
      return {
        ok: true,
        path: params.outputPath,
        note: `Trimmed to scene pacing by re-encode (${finalDuration?.toFixed(1) ?? target.toFixed(1)}s).`,
        durationSec: finalDuration ?? target,
      };
    }
    return {
      ok: false,
      path: params.inputPath,
      note: 'Trim failed — whole clip kept; approval should check pacing.',
      durationSec: sourceDuration,
    };
  } catch (err) {
    return {
      ok: false,
      path: params.inputPath,
      note: `Trim failed (${err instanceof Error ? err.message : 'unknown error'}) — whole clip kept.`,
      durationSec: null,
    };
  }
}

function verifyDownloadedVideo(filePath: string): { ok: boolean; bytes: number; reason?: string } {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size <= 0) return { ok: false, bytes: stat.size, reason: 'empty file' };
    const fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(12);
    fs.readSync(fd, header, 0, 12, 0);
    fs.closeSync(fd);
    const isMp4 = header.toString('ascii', 4, 8) === 'ftyp';
    const isWebm = header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3;
    if (!isMp4 && !isWebm) return { ok: false, bytes: stat.size, reason: 'not a recognisable video file' };
    return { ok: true, bytes: stat.size };
  } catch {
    return { ok: false, bytes: 0, reason: 'missing file' };
  }
}

async function downloadClipWithYtDlp(params: {
  ytDlpPath: string;
  url: string;
  destPath: string;
  spawnImpl?: SpawnImpl;
}): Promise<{ ok: boolean; note: string }> {
  const spawnImpl = params.spawnImpl ?? defaultSpawn;
  fs.mkdirSync(path.dirname(params.destPath), { recursive: true });
  const args = buildYtDlpDownloadArgs({
    url: params.url,
    outputTemplate: params.destPath.replace(/\.mp4$/, '.%(ext)s'),
  });
  const result = await spawnImpl(params.ytDlpPath, args, { timeoutMs: 180_000 });
  // yt-dlp may land a different extension; normalise to destPath.
  if (!fs.existsSync(params.destPath)) {
    const dir = path.dirname(params.destPath);
    const stem = path.basename(params.destPath).replace(/\.mp4$/, '');
    const landed = fs
      .readdirSync(dir)
      .find((f) => f.startsWith(stem) && /\.(mp4|webm|mkv|mov)$/i.test(f));
    if (landed) fs.renameSync(path.join(dir, landed), params.destPath);
  }
  if (!fs.existsSync(params.destPath)) {
    const tail = result.stderr.trim().split('\n').slice(-2).join(' ');
    return { ok: false, note: `Download failed${tail ? `: ${tail}` : ''}.` };
  }
  const verification = verifyDownloadedVideo(params.destPath);
  if (!verification.ok) {
    return { ok: false, note: `Downloaded file failed verification (${verification.reason}).` };
  }
  if (verification.bytes > MAX_VIDEO_DOWNLOAD_BYTES) {
    return { ok: false, note: 'Downloaded clip exceeds the ~25 MB cap.' };
  }
  return { ok: true, note: 'Downloaded and verified on disk.' };
}

function buildThirdPartyAsset(params: {
  creatorId: string;
  title: string;
  sourceLabel: string;
  sourcePageUrl: string;
  creatorCredit: string;
  fileName: string;
  durationSec: number | null;
  tags: string[];
}): AssetProvenance {
  const filePath = path.join(DATA_ROOT, params.creatorId, 'media', params.fileName);
  const verification = verifyDownloadedVideo(filePath);
  return {
    id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: params.title,
    kind: 'stock_fallback',
    origin: 'third_party_reference',
    source: `${params.sourceLabel} (${params.sourcePageUrl})`,
    creatorCredit: params.creatorCredit || 'Unknown creator',
    licence: LICENCE_UNKNOWN,
    commercialAllowed: false,
    addedAt: new Date().toISOString(),
    mediaUrl: `/api/creators/${params.creatorId}/media/${params.fileName}`,
    mimeType: 'video/mp4',
    mediaKind: 'video',
    sourcePageUrl: params.sourcePageUrl,
    durationSec: params.durationSec ?? undefined,
    tags: params.tags,
    verifiedAt: verification.ok ? new Date().toISOString() : undefined,
    verifiedBytes: verification.bytes,
  };
}

// ---------------------------------------------------------------------------
// Per-scene YouTube rung + Instagram pasted URL
// ---------------------------------------------------------------------------

export interface VideoSourcingDeps {
  spawnImpl?: SpawnImpl;
  fetchImpl?: typeof fetch;
  apiKey?: string;
  /** Skip the lazy yt-dlp download (tests). */
  allowYtDlpDownload?: boolean;
  /** Override the yt-dlp download directory (tests). */
  ytDlpBinDir?: string;
}

/**
 * The YouTube rung for one scene: search, try the top candidates in order,
 * download, trim to pacing, record provenance. Returns asset=null with a
 * plain note when anything is unavailable — the caller then falls through
 * to the next rung (text card). Never throws.
 */
export async function sourceYouTubeClipForScene(params: {
  workspace: CreatorWorkspace;
  sceneNumber: number;
  query: string;
  durationSec: number;
  deps?: VideoSourcingDeps;
}): Promise<{ asset: AssetProvenance | null; note: string }> {
  const deps = params.deps ?? {};
  try {
    const ytDlp = await ensureYtDlp({
      spawnImpl: deps.spawnImpl,
      fetchImpl: deps.fetchImpl,
      allowDownload: deps.allowYtDlpDownload ?? true,
      binDir: deps.ytDlpBinDir,
    });
    if (!ytDlp.available || !ytDlp.path) {
      return { asset: null, note: `Scene ${params.sceneNumber}: ${ytDlp.note}` };
    }
    const { candidates, note } = await searchYouTubeCandidates({
      query: params.query,
      apiKey: deps.apiKey,
      fetchImpl: deps.fetchImpl,
    });
    if (candidates.length === 0) {
      return {
        asset: null,
        note: `Scene ${params.sceneNumber}: ${note ?? 'YouTube search returned no candidates.'}`,
      };
    }
    const mediaDir = path.join(DATA_ROOT, params.workspace.id, 'media');
    const failures: string[] = [];
    for (const candidate of candidates.slice(0, 3)) {
      const fileName = `youtube-scene${params.sceneNumber}-${candidate.videoId}.mp4`;
      const destPath = path.join(mediaDir, fileName);
      const download = await downloadClipWithYtDlp({
        ytDlpPath: ytDlp.path,
        url: candidate.url,
        destPath,
        spawnImpl: deps.spawnImpl,
      });
      if (!download.ok) {
        failures.push(`${candidate.videoId}: ${download.note}`);
        continue;
      }
      const trimmedPath = path.join(mediaDir, `youtube-scene${params.sceneNumber}-${candidate.videoId}-trim.mp4`);
      const trim = await trimClipToDuration({
        inputPath: destPath,
        outputPath: trimmedPath,
        durationSec: params.durationSec,
        spawnImpl: deps.spawnImpl,
      });
      const finalName = path.basename(trim.path);
      const asset = buildThirdPartyAsset({
        creatorId: params.workspace.id,
        title: candidate.title,
        sourceLabel: 'YouTube Video',
        sourcePageUrl: candidate.url,
        creatorCredit: candidate.channelTitle,
        fileName: finalName,
        durationSec: trim.durationSec,
        tags: ['youtube_video', 'third_party_reference'],
      });
      params.workspace.materials.unshift(asset);
      return {
        asset,
        note: `Scene ${params.sceneNumber}: YouTube clip sourced (${candidate.url}); licence unknown, human approval is the control. ${trim.note}`,
      };
    }
    return {
      asset: null,
      note: `Scene ${params.sceneNumber}: YouTube candidates could not be downloaded (${failures.slice(0, 2).join('; ')}).`,
    };
  } catch (err) {
    return {
      asset: null,
      note: `Scene ${params.sceneNumber}: YouTube sourcing failed (${err instanceof Error ? err.message : 'unknown error'}).`,
    };
  }
}

/**
 * Instagram pasted-URL pull. Throws plain-language errors for the endpoint
 * to surface (invalid URL, yt-dlp unavailable, download failure).
 */
export async function downloadInstagramReelClip(params: {
  workspace: CreatorWorkspace;
  url: string;
  trimToSec?: number;
  deps?: VideoSourcingDeps;
}): Promise<{ asset: AssetProvenance; note: string }> {
  const url = params.url.trim();
  if (!isInstagramReelUrl(url)) {
    throw new Error(
      'That does not look like an Instagram reel URL. Paste a link like https://www.instagram.com/reel/<id>/ — Instagram sourcing is pasted-URL only (no public search API).'
    );
  }
  const deps = params.deps ?? {};
  const ytDlp = await ensureYtDlp({
    spawnImpl: deps.spawnImpl,
    fetchImpl: deps.fetchImpl,
    allowDownload: deps.allowYtDlpDownload ?? true,
    binDir: deps.ytDlpBinDir,
  });
  if (!ytDlp.available || !ytDlp.path) {
    throw new Error(ytDlp.note);
  }
  const shortcode = url.match(/\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/)?.[1] ?? 'clip';
  const mediaDir = path.join(DATA_ROOT, params.workspace.id, 'media');
  const fileName = `instagram-${shortcode}.mp4`;
  const destPath = path.join(mediaDir, fileName);
  const download = await downloadClipWithYtDlp({
    ytDlpPath: ytDlp.path,
    url,
    destPath,
    spawnImpl: deps.spawnImpl,
  });
  if (!download.ok) {
    throw new Error(`Instagram clip could not be downloaded. ${download.note}`);
  }
  let finalPath = destPath;
  let durationSec = await probeDurationSec(destPath, deps.spawnImpl ?? defaultSpawn);
  let trimNote = '';
  if (params.trimToSec && params.trimToSec > 0) {
    const trim = await trimClipToDuration({
      inputPath: destPath,
      outputPath: path.join(mediaDir, `instagram-${shortcode}-trim.mp4`),
      durationSec: params.trimToSec,
      spawnImpl: deps.spawnImpl,
    });
    finalPath = trim.path;
    durationSec = trim.durationSec ?? durationSec;
    trimNote = ` ${trim.note}`;
  }
  const asset = buildThirdPartyAsset({
    creatorId: params.workspace.id,
    title: `Instagram reel ${shortcode}`,
    sourceLabel: 'Instagram Reel',
    sourcePageUrl: url,
    creatorCredit: 'Unknown creator',
    fileName: path.basename(finalPath),
    durationSec,
    tags: ['instagram_reel', 'third_party_reference'],
  });
  params.workspace.materials.unshift(asset);
  return {
    asset,
    note: `Instagram clip pulled from pasted URL; licence unknown, human approval is the control.${trimNote}`,
  };
}

// ---------------------------------------------------------------------------
// Compact status surface
// ---------------------------------------------------------------------------

export interface VideoSourcingStatus {
  youtube: {
    apiKeyConfigured: boolean;
    ytDlpAvailable: boolean;
    note: string;
  };
  instagram: {
    mode: 'pasted_url_only';
    ytDlpAvailable: boolean;
    note: string;
  };
}

export async function videoSourcingStatus(params?: {
  spawnImpl?: SpawnImpl;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  arch?: string;
  binDir?: string;
}): Promise<VideoSourcingStatus> {
  const env = params?.env ?? process.env;
  const apiKeyConfigured = Boolean((env.YOUTUBE_API_KEY ?? '').trim());
  // Status never downloads; an unverified data/bin copy therefore reports
  // off here and is replaced with a verified copy on first sourcing use.
  const ytDlp = await ensureYtDlp({
    spawnImpl: params?.spawnImpl,
    env,
    platform: params?.platform,
    arch: params?.arch,
    binDir: params?.binDir,
    allowDownload: false,
  });
  const youtubeNote = !apiKeyConfigured
    ? 'YouTube sourcing off: YOUTUBE_API_KEY is not set.'
    : !ytDlp.available
      ? `YouTube sourcing off: ${ytDlp.note}`
      : 'YouTube sourcing on: per-scene search + download, licence unknown, human approval is the control.';
  return {
    youtube: { apiKeyConfigured, ytDlpAvailable: ytDlp.available, note: youtubeNote },
    instagram: {
      mode: 'pasted_url_only',
      ytDlpAvailable: ytDlp.available,
      note: ytDlp.available
        ? 'Instagram sourcing is pasted-URL only (no public search API; app token invalid).'
        : `Instagram pasted-URL sourcing off: ${ytDlp.note}`,
    },
  };
}
