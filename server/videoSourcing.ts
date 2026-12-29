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
 * - Batch 35: the lazy binary download (sums + binary) rides the
 *   DNS-pinned download transport by default — every GitHub redirect
 *   hop re-validated/re-pinned, body capped, attested-only. An
 *   injected fetchImpl (tests) is disclosed UNPINNED in the status
 *   note. Pinning never replaces checksum verification: the binary
 *   still installs only after its SHA-256 matches the official sums.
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
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import type { AssetProvenance, CreatorWorkspace } from '../src/types/studio';
import { LICENCE_UNKNOWN } from '../src/lib/licenceRules';
import {
  verifyPremiseFrames,
  type PremiseVisionVerdict,
  type VisionModelCaller,
} from './stockVision';
import { getSharedQuotaBudget } from './quotaBudget';
import { fetchSearchApi } from './searchApiFetch';
import { fetchPinnedDownload } from './pinnedDownloadFetch';
import type { DnsResolver, PinnedConnector } from './dnsPin';
import { isScreenedText, safeScreenedText } from './ffmpegAnalysis';
import { isSafeLocalStagedPath } from './ffprobeVerify';
import {
  capTimeoutMs,
  createSourcingBudget,
  HOST_CLASS_YOUTUBE_DOWNLOAD,
  HOST_CLASS_YOUTUBE_SEARCH,
  HOST_CLASS_YTDLP_RELEASE,
  isDownloadTimeoutError,
  raceWithBudget,
  SOURCING_PER_SCENE_YOUTUBE_BUDGET_MS,
  SOURCING_PREMISE_BUDGET_MS,
  type SourcingBudget,
} from './sourcingDeadline';

export const MAX_VIDEO_DOWNLOAD_BYTES = 25 * 1024 * 1024; // ~25 MB cap per clip
/** 16 Dec 2026 panel failure: premise download pulled 54MB partial and
 * hung past its cap (grandchildren held pipes). Hard bounds now: */
export const CLIP_DOWNLOAD_MAX_MS = 60_000;
export const CLIP_DOWNLOAD_MAX_HEIGHT = 720;
export const CLIP_SECTION_MAX_SEC = 15;
/**
 * Batch 83 owner fix (batch82 hunt #2) disclosed bounds: search
 * maxResults 1..10, rank candidates <=50, premise/query text
 * <=500 chars screened, download maxBytes clamped to the 25MB
 * cap, trim duration <=600s / start <=3600s, probe duration
 * <=14400s. Corrupt/screened text is withheld, never echoed;
 * yt-dlp/ffmpeg/ffprobe only ever receive validated URLs and
 * safe local paths (no leading-dash option injection).
 */
export const VIDEO_SEARCH_MAX_RESULTS = 10;
export const VIDEO_RANK_MAX_CANDIDATES = 50;
export const VIDEO_MAX_QUERY_CHARS = 500;
export const VIDEO_MAX_TRIM_SEC = 600;
export const VIDEO_MAX_START_SEC = 3600;
export const VIDEO_MAX_PROBE_SEC = 14_400;

/** Getter-safe snapshot of only the known keys a function reads. */
function pick83<T extends object>(params: T, keys: string[]): T | null {
  try {
    if (!params || typeof params !== 'object' || Array.isArray(params)) return null;
    const out: Record<string, unknown> = {};
    for (const key of keys) out[key] = (params as Record<string, unknown>)[key];
    return out as T;
  } catch { return null; }
}
function snapArr83(raw: unknown): unknown[] | null {
  try { return Array.isArray(raw) ? raw.slice() : null; } catch { return null; }
}
/** Bounded unscreened text, or '' when corrupt/screened. */
function cleanText83(v: unknown, max: number): string {
  if (typeof v !== 'string' || v.length > max || isScreenedText(v)) return '';
  return v.replace(/\s+/g, ' ').trim();
}
function errNote83(err: unknown, max = 160): string {
  let msg = '';
  try { msg = err instanceof Error ? err.message : ''; } catch { msg = ''; }
  return safeScreenedText(msg, max, 'detail withheld');
}
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
const BIN_DIR = path.resolve(process.cwd(), 'data', 'bin');

export type SpawnImpl = (
  command: string,
  args: string[],
  options?: { timeoutMs?: number; signal?: AbortSignal }
) => Promise<{
  code: number;
  stdout: string;
  stderr: string;
  /**
   * Batch 12A: true only when the spawn was killed by its own
   * timeout (a hang), as opposed to an ordinary non-zero exit.
   * The sourcing circuit breaker trips on this, never on ordinary
   * failures.
   */
  timedOut?: boolean;
}>;

/** Default spawn: argument array, no shell, hard timeout.
 * 16 Dec: SIGKILL to yt-dlp alone left ffmpeg/downloader grandchildren
 * holding stdout/stderr pipes, so 'close' never fired and the 600s job
 * watchdog killed the panel cell. Spawn in its own process group
 * (POSIX), kill the GROUP on timeout/abort, destroy pipes, and resolve
 * on a short grace timer even if close never arrives. */
export const defaultSpawn: SpawnImpl = (command, args, options) =>
  new Promise((resolve) => {
    const child = spawn(command, args, {
      shell: false,
      detached: process.platform !== 'win32',
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    const finish = (code: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { options?.signal?.removeEventListener('abort', onAbort); } catch { /* noop */ }
      resolve({ code, stdout, stderr, timedOut });
    };
    const killTree = () => {
      try {
        if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch { try { child.kill('SIGKILL'); } catch { /* gone */ } }
      try { child.stdout?.destroy(); } catch { /* noop */ }
      try { child.stderr?.destroy(); } catch { /* noop */ }
      // Never wait on close: grandchildren may hold pipes open.
      setTimeout(() => finish(-1), 250).unref?.();
    };
    const onAbort = () => { timedOut = true; killTree(); };
    const timer = setTimeout(() => { timedOut = true; killTree(); },
      Math.max(1, options?.timeoutMs ?? 120_000));
    if (options?.signal) {
      if (options.signal.aborted) onAbort();
      else { try { options.signal.addEventListener('abort', onAbort, { once: true }); } catch { /* noop */ } }
    }
    child.stdout.on('data', (d) => {
      if (stdout.length < 262_144) stdout += String(d).slice(0, 262_144);
    });
    child.stderr.on('data', (d) => {
      if (stderr.length < 262_144) stderr += String(d).slice(0, 262_144);
    });
    child.on('error', (err) => { stderr += errNote83(err); finish(-1); });
    child.on('close', (code) => finish(code ?? -1));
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
  if (typeof sumsText !== 'string' || sumsText.length > MAX_SUMS_BYTES
    || typeof assetName !== 'string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(assetName)) return null;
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
  spawnImpl: SpawnImpl,
  budget?: SourcingBudget
): Promise<boolean> {
  try {
    const result = await spawnImpl(candidate, ['--version'], {
      timeoutMs: capTimeoutMs(budget, 15_000),
    });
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
  /** Injected fetch (tests) = UNPINNED, disclosed. Absent = pinned. */
  fetchImpl?: typeof fetch;
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
  spawnImpl: SpawnImpl;
  platform: NodeJS.Platform;
  asset: string;
  binDir: string;
  cached: string;
  sourcingBudget?: SourcingBudget;
}): Promise<YtDlpStatus> {
  const { fetchImpl, pinnedResolver, pinnedConnector, spawnImpl, platform, asset, binDir, cached, sourcingBudget } = params;
  const sumsUrl = `${YTDLP_RELEASE_BASE}/${YTDLP_SUMS_ASSET}`;
  const assetUrl = `${YTDLP_RELEASE_BASE}/${asset}`;
  const refuse = (reason: string): YtDlpStatus =>
    unavailable(
      `yt-dlp not available — ${reason} Refusing to run an unverified binary; ` +
        'YouTube/Instagram sourcing off. Install yt-dlp or set PROOFCUT_YTDLP_PATH.'
    );
  let tmpPath: string | null = null;
  // Batch 35 transport disclosures (host/label only), surfaced in
  // the status note so a pinned vs injected-unpinned download is
  // never mislabelled.
  const transportNotes: string[] = [];
  const noteTransport = (note: string) => {
    if (!transportNotes.includes(note)) transportNotes.push(note);
  };
  try {
    const sumsRes = await fetchPinnedDownload(sumsUrl, {
      label: 'yt-dlp release checksum download',
      timeoutMs: Math.max(1, Math.min(capTimeoutMs(sourcingBudget, 30_000), 120_000)),
      maxBytes: MAX_SUMS_BYTES,
      fetchImpl,
      pinnedResolver,
      pinnedConnector,
      onDisclosure: noteTransport,
    });
    if (!sumsRes.ok) {
      return refuse(`could not fetch the official ${YTDLP_SUMS_ASSET} (HTTP ${sumsRes.status}).`);
    }
    const sumsText = sumsRes.text();
    if (sumsText.length > MAX_SUMS_BYTES) {
      return refuse(`the official ${YTDLP_SUMS_ASSET} response was unexpectedly large.`);
    }
    const expectedHash = parseSha256Sums(sumsText, asset);
    if (!expectedHash) {
      return refuse(
        `the official ${YTDLP_SUMS_ASSET} does not list a single SHA-256 for ${asset}.`
      );
    }

    // Pinned transport planning bound is 120s per hop (was a 180s
    // plain-fetch timeout); the sourcing budget cap still applies.
    const res = await fetchPinnedDownload(assetUrl, {
      label: 'yt-dlp release binary download',
      timeoutMs: Math.max(1, Math.min(capTimeoutMs(sourcingBudget, 180_000), 120_000)),
      maxBytes: MAX_YTDLP_BYTES,
      fetchImpl,
      pinnedResolver,
      pinnedConnector,
      onDisclosure: noteTransport,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${asset}`);
    const buf = res.body;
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

    if (await probeYtDlp(cached, spawnImpl, sourcingBudget)) {
      return {
        available: true,
        path: cached,
        source: 'lazy-download',
        note:
          `yt-dlp downloaded on first use into data/bin (SHA-256 verified against the official ${YTDLP_SUMS_ASSET}). ` +
          transportNotes.join(' '),
      };
    }
    return unavailable(
      'yt-dlp was downloaded and SHA-256 verified but did not run on this machine — ' +
        'YouTube/Instagram sourcing off. Install yt-dlp or set PROOFCUT_YTDLP_PATH.'
    );
  } catch (err) {
    // Batch 12A: a hung release download trips its host class so
    // later scenes do not re-attempt the same hang this run.
    if (isDownloadTimeoutError(err)) {
      sourcingBudget?.trip(
        HOST_CLASS_YTDLP_RELEASE,
        `yt-dlp release download did not finish within ${Math.round(capTimeoutMs(sourcingBudget, 180_000) / 1000)}s`
      );
    }
    return unavailable(
      `yt-dlp not available (download failed: ${errNote83(err)}) — ` +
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
  /** Injected fetch (tests) = UNPINNED, disclosed. Absent = pinned. */
  fetchImpl?: typeof fetch;
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
  allowDownload?: boolean;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  arch?: string;
  binDir?: string;
  /** Batch 12A: overall sourcing deadline + circuit breaker. */
  sourcingBudget?: SourcingBudget;
}): Promise<YtDlpStatus> {
  const snap = params === undefined
    ? {} as NonNullable<typeof params>
    : pick83(params, ['spawnImpl', 'fetchImpl', 'pinnedResolver', 'pinnedConnector', 'allowDownload', 'env', 'platform', 'arch', 'binDir', 'sourcingBudget']);
  if (!snap) return unavailable('yt-dlp not available — input corrupt (withheld); YouTube/Instagram sourcing off.');
  params = snap;
  const spawnImpl = typeof params.spawnImpl === 'function' ? params.spawnImpl : defaultSpawn;
  const env = (params.env && typeof params.env === 'object' ? params.env : process.env) as NodeJS.ProcessEnv;
  const platform = typeof params.platform === 'string' ? params.platform : process.platform;
  const arch = typeof params.arch === 'string' ? params.arch : process.arch;
  const binDir = typeof params.binDir === 'string' && params.binDir.length <= 1024
    ? params.binDir : BIN_DIR;

  const budget = params?.sourcingBudget;
  let envPath = '';
  try {
    envPath = typeof env.PROOFCUT_YTDLP_PATH === 'string'
      ? env.PROOFCUT_YTDLP_PATH.trim().slice(0, 1024) : '';
  } catch { envPath = ''; }
  // Batch 14E: a configured-but-broken env override previously fell
  // through to system/download silently, hiding the misconfiguration.
  let envProbeNote = '';
  if (envPath) {
    if (await probeYtDlp(envPath, spawnImpl, budget)) {
      return { available: true, path: envPath, source: 'env', note: 'yt-dlp available (PROOFCUT_YTDLP_PATH).' };
    }
    envProbeNote = ` PROOFCUT_YTDLP_PATH is set (${safeScreenedText(envPath, 200, '[withheld]')}) but that binary did not run as yt-dlp; it was not used.`;
  }
  if (await probeYtDlp('yt-dlp', spawnImpl, budget)) {
    return { available: true, path: 'yt-dlp', source: 'system', note: `yt-dlp available (system install).${envProbeNote}` };
  }

  const asset = releaseAssetName(platform, arch);
  const cached = lazyBinaryPath(platform, binDir);
  if (fs.existsSync(cached)) {
    if (await isVerifiedCachedBinary(cached, asset)) {
      if (await probeYtDlp(cached, spawnImpl, budget)) {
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
          `on this machine. YouTube/Instagram sourcing off. Install yt-dlp or set PROOFCUT_YTDLP_PATH.${envProbeNote}`
      );
    }
    if (!params?.allowDownload) {
      return unavailable(
        'yt-dlp not available — a downloaded copy exists in data/bin but is not SHA-256-verified, ' +
          'so it will not be run. It is replaced with a verified copy on first sourcing use, ' +
          `or install yt-dlp / set PROOFCUT_YTDLP_PATH.${envProbeNote}`
      );
    }
    // allowDownload: fall through and replace it with a verified download.
    // It is not probed or executed in the meantime.
  }

  if (!params?.allowDownload) {
    return unavailable(
      `yt-dlp not available — YouTube/Instagram sourcing off. It downloads lazily on first sourcing use, or install yt-dlp / set PROOFCUT_YTDLP_PATH.${envProbeNote}`
    );
  }
  if (!asset) {
    return unavailable(
      `yt-dlp not available — yt-dlp publishes no standalone binary for ${safeScreenedText(platform, 32, '[withheld]')}/${safeScreenedText(arch, 32, '[withheld]')}, ` +
        'so there is nothing verified to download. YouTube/Instagram sourcing off. ' +
        `Install yt-dlp or set PROOFCUT_YTDLP_PATH.${envProbeNote}`
    );
  }
  // Batch 12A: never start the lazy binary download with the
  // sourcing deadline already spent, or after its host class hung
  // once this run — sourcing falls through disclosed instead.
  if (budget?.exhausted()) {
    budget.noteExhausted('before the lazy yt-dlp binary download');
    return unavailable(
      'yt-dlp not available — sourcing deadline budget exhausted before the lazy binary ' +
        'download could start. YouTube/Instagram sourcing off for this run.'
    );
  }
  if (budget?.isTripped(HOST_CLASS_YTDLP_RELEASE)) {
    return unavailable(
      'yt-dlp not available — its release download timed out earlier this run ' +
        '(circuit breaker); not re-attempted. YouTube/Instagram sourcing off for this run.'
    );
  }
  return downloadVerifiedYtDlp({
    fetchImpl: params.fetchImpl,
    pinnedResolver: params.pinnedResolver,
    pinnedConnector: params.pinnedConnector,
    spawnImpl,
    platform,
    asset,
    binDir,
    cached,
    sourcingBudget: budget,
  });
}

// ---------------------------------------------------------------------------
// URL validation
// ---------------------------------------------------------------------------

export function isYouTubeUrl(raw: string): boolean {
  if (typeof raw !== 'string' || raw.length > 2048 || raw.trim() !== raw
    || /[\s\u0000-\u001f\u007f]/.test(raw) || isScreenedText(raw)) return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
    if (u.hostname === 'youtu.be') {
      return /^\/[A-Za-z0-9_-]{1,64}\/?$/.test(u.pathname);
    }
    if (!['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(u.hostname)) return false;
    if (u.pathname === '/watch') return VIDEO_ID_RE.test(u.searchParams.get('v') ?? '');
    return /^\/(shorts|live|embed)\/[A-Za-z0-9_-]{1,64}\/?$/.test(u.pathname);
  } catch {
    return false;
  }
}

export function isInstagramReelUrl(raw: string): boolean {
  if (typeof raw !== 'string' || raw.length > 2048 || raw.trim() !== raw
    || /[\s\u0000-\u001f\u007f]/.test(raw) || isScreenedText(raw)) return false;
  try {
    const u = new URL(raw);
    return (
      (u.hostname === 'www.instagram.com' || u.hostname === 'instagram.com') &&
      u.protocol === 'https:' && !u.username && !u.password && !u.port &&
      /^\/(reel|reels|p|tv)\/[A-Za-z0-9_-]{1,64}\/?$/.test(u.pathname)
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

/**
 * yt-dlp ytsearch fallback (15 Dec 2026 sourcing fix): keyless
 * YouTube search when the Data API key is missing or the API
 * search fails. Argument array, no shell; the query rides inside
 * the ytsearchN: prefix so it can never become an option. Licence
 * stays unknown downstream; premise vision verification unchanged.
 */
export async function searchYouTubeViaYtDlp(params: {
  query: string;
  maxResults: number;
  spawnImpl?: SpawnImpl;
  sourcingBudget?: SourcingBudget;
}): Promise<{ candidates: YouTubeCandidate[]; note: string }> {
  const query = cleanText83(params.query, VIDEO_MAX_QUERY_CHARS);
  if (!query) return { candidates: [], note: 'ytsearch query screened (withheld); no search made.' };
  const spawnImpl = typeof params.spawnImpl === 'function' ? params.spawnImpl : defaultSpawn;
  const ytDlp = await ensureYtDlp({
    spawnImpl,
    allowDownload: true,
    sourcingBudget: params.sourcingBudget,
  });
  if (!ytDlp.available || !ytDlp.path) {
    return { candidates: [], note: `ytsearch fallback unavailable: ${ytDlp.note}` };
  }
  const n = Math.min(VIDEO_SEARCH_MAX_RESULTS, Math.max(1, Math.floor(params.maxResults) || 5));
  const result = await spawnImpl(ytDlp.path, [
    ...ytDlpTlsArgs(process.platform, process.env),
    '--no-playlist',
    '--no-warnings',
    '--print', '%(id)s\t%(channel)s\t%(title)s',
    `ytsearch${n}:${query}`,
  ], { timeoutMs: capTimeoutMs(params.sourcingBudget, 45_000) });
  if (result.timedOut) {
    params.sourcingBudget?.trip(
      HOST_CLASS_YOUTUBE_SEARCH,
      'ytsearch did not finish within its timeout');
    return { candidates: [], note: 'ytsearch fallback timed out; circuit breaker tripped for YouTube search this run.' };
  }
  const candidates: YouTubeCandidate[] = [];
  for (const line of String(result.stdout ?? '').split('\n').slice(0, 50)) {
    const [videoId, channel, ...titleParts] = line.split('\t');
    if (!videoId || !VIDEO_ID_RE.test(videoId.trim())) continue;
    candidates.push({
      videoId: videoId.trim(),
      title: safeScreenedText(titleParts.join(' '), 200, 'Untitled YouTube video'),
      channelTitle: safeScreenedText(channel, 100, 'Unknown channel'),
      url: `https://www.youtube.com/watch?v=${videoId.trim()}`,
    });
    if (candidates.length >= n) break;
  }
  return {
    candidates,
    note: candidates.length > 0
      ? `YouTube candidates via yt-dlp ytsearch fallback (keyless; licence unknown, vision verification still applies).`
      : 'ytsearch fallback returned no candidates.',
  };
}

export async function searchYouTubeCandidates(params: {
  query: string;
  apiKey?: string;
  /**
   * Injectable fetch (tests). Batch 33: supplied = UNPINNED and
   * disclosed (fetchReady false); absent = DNS-pinned transport.
   */
  fetchImpl?: typeof fetch;
  /** Batch 33: injectable DNS resolver / pinned connector (tests). */
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
  maxResults?: number;
  /** Batch 12A: overall sourcing deadline + circuit breaker. */
  sourcingBudget?: SourcingBudget;
  /** Injectable spawn for the ytsearch fallback (tests). */
  spawnImpl?: SpawnImpl;
}): Promise<{
  candidates: YouTubeCandidate[];
  note?: string;
  /** Batch 33: true only on pinned-transport attestation. */
  fetchReady: boolean;
  /** Batch 33: transport disclosure (host only; never the key URL). */
  transportDisclosure?: string;
}> {
  const snap = pick83(params, ['query', 'apiKey', 'fetchImpl', 'pinnedResolver', 'pinnedConnector', 'maxResults', 'sourcingBudget', 'spawnImpl']);
  if (!snap) {
    return { candidates: [], fetchReady: false, note: 'YouTube search input is corrupt (withheld); no search made.' };
  }
  params = snap;
  const query = cleanText83(params.query, VIDEO_MAX_QUERY_CHARS);
  if (!query) {
    return { candidates: [], fetchReady: false, note: 'YouTube search query is corrupt or screened (withheld); no search made.' };
  }
  // 15 Dec 2026: Google key chain (mirrors resolveYouTubeApiKey)
  // when no explicit key was passed; explicit '' disables the API
  // rung AND the ytsearch fallback (caller/test opt-out).
  const envKey = process.env.YOUTUBE_API_KEY
    ?? process.env.GOOGLE_API_KEY_2
    ?? process.env.USER_GEMINI_API_KEY
    ?? process.env.GEMINI_API_KEY
    ?? process.env.GOOGLE_API_KEY
    ?? '';
  const rawKey = params.apiKey ?? envKey;
  const apiKey = typeof rawKey === 'string' && rawKey.length <= 256
    && !/[\s\u0000-\u001f\u007f]/.test(rawKey) ? rawKey.trim() : '';
  const maxResultsEarly = typeof params.maxResults === 'number'
    && Number.isFinite(params.maxResults)
    ? Math.min(VIDEO_SEARCH_MAX_RESULTS, Math.max(1, Math.floor(params.maxResults)))
    : 5;
  const ytSearchEligible = params.apiKey !== ''
    && !params.fetchImpl && !params.pinnedResolver && !params.pinnedConnector;
  if (!apiKey) {
    if (ytSearchEligible) {
      const fb = await searchYouTubeViaYtDlp({
        query, maxResults: maxResultsEarly,
        spawnImpl: params.spawnImpl, sourcingBudget: params.sourcingBudget,
      });
      return {
        candidates: fb.candidates,
        fetchReady: false,
        note: `YOUTUBE_API_KEY is not set. ${fb.note}`,
      };
    }
    return {
      candidates: [],
      fetchReady: false,
      note: 'YOUTUBE_API_KEY is not set — YouTube search is off. Add the key in setup to enable YouTube sourcing.',
    };
  }
  const budget = params.sourcingBudget;
  if (budget?.isTripped(HOST_CLASS_YOUTUBE_SEARCH)) {
    return {
      candidates: [],
      fetchReady: false,
      note: 'YouTube search skipped — googleapis.com timed out earlier this run (circuit breaker).',
    };
  }
  if (budget?.exhausted()) {
    budget.noteExhausted('before a YouTube search');
    return { candidates: [], fetchReady: false, note: 'YouTube search skipped — sourcing deadline budget exhausted.' };
  }
  // Batch 83: integer-bound maxResults + URLSearchParams — a
  // '5&key=evil' value can no longer inject a second key param.
  const maxResults = typeof params.maxResults === 'number'
    && Number.isFinite(params.maxResults)
    ? Math.min(VIDEO_SEARCH_MAX_RESULTS, Math.max(1, Math.floor(params.maxResults)))
    : 5;
  const searchParams = new URLSearchParams({
    part: 'snippet', type: 'video', maxResults: String(maxResults),
    q: query, key: apiKey,
  });
  const url = `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`;
  try {
    // Batch 12A: this fetch previously had NO timeout — a hung
    // googleapis connection could eat the whole job by itself.
    // 10s matches the stock search caps; the budget can only shrink it.
    // Batch 33: pinned transport by default (redirect hops
    // re-planned); injected fetch disclosed unpinned. The key rides
    // in the query string, so disclosures carry the host only.
    const res = await fetchSearchApi(url, {
      label: 'YouTube',
      timeoutMs: capTimeoutMs(budget, 10_000),
      fetchImpl: params.fetchImpl,
      pinnedResolver: params.pinnedResolver,
      pinnedConnector: params.pinnedConnector,
    });
    if (!res.ok) {
      // Batch 14E: a 403 quotaExceeded (daily YouTube Data API quota)
      // previously read the same as any HTTP failure, so a quota-dead
      // rung looked like a transient error in the run record.
      let detail = '';
      try {
        const body = res.json<{
          error?: { message?: string; errors?: Array<{ reason?: string }> };
        }>();
        const reason = body.error?.errors?.[0]?.reason;
        if (typeof reason === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(reason)) {
          detail = ` (${reason})`;
        } else if (body.error?.message) {
          detail = ` (${safeScreenedText(body.error.message, 120, 'detail withheld')})`;
        }
      } catch {
        // Non-JSON error body; the status alone is disclosed.
      }
      const quotaHint =
        res.status === 403 && /quota/i.test(detail)
          ? ' YouTube Data API daily quota appears exhausted; YouTube sourcing will keep failing until it resets.'
          : '';
      if (ytSearchEligible) {
        const fb = await searchYouTubeViaYtDlp({
          query, maxResults: maxResultsEarly,
          spawnImpl: params.spawnImpl, sourcingBudget: budget,
        });
        if (fb.candidates.length > 0) {
          return {
            candidates: fb.candidates,
            fetchReady: false,
            transportDisclosure: safeScreenedText(res.disclosure, 300, '') || undefined,
            note: `YouTube Data API search failed (HTTP ${res.status}${detail}).${quotaHint} ${fb.note}`,
          };
        }
      }
      return {
        candidates: [],
        fetchReady: res.fetchReady,
        transportDisclosure: safeScreenedText(res.disclosure, 300, '') || undefined,
        note: `YouTube search failed (HTTP ${res.status}${detail}).${quotaHint}`,
      };
    }
    const data = res.json<{
      items?: Array<{
        id?: { videoId?: string };
        snippet?: { title?: string; channelTitle?: string };
      }>;
    }>();
    const rawItems = snapArr83(data.items) ?? [];
    const candidates: YouTubeCandidate[] = [];
    for (const rawItem of rawItems.slice(0, VIDEO_SEARCH_MAX_RESULTS)) {
      try {
        const item = rawItem as {
          id?: { videoId?: unknown };
          snippet?: { title?: unknown; channelTitle?: unknown };
        };
        const videoId = item?.id?.videoId;
        if (typeof videoId !== 'string' || !VIDEO_ID_RE.test(videoId)) continue;
        candidates.push({
          videoId,
          title: safeScreenedText(item.snippet?.title, 200, 'Untitled YouTube video'),
          channelTitle: safeScreenedText(item.snippet?.channelTitle, 100, 'Unknown channel'),
          url: `https://www.youtube.com/watch?v=${videoId}`,
        });
      } catch { /* corrupt item dropped, never echoed */ }
    }
    return { candidates, fetchReady: res.fetchReady, transportDisclosure: safeScreenedText(res.disclosure, 300, '') || undefined };
  } catch (err) {
    if (isDownloadTimeoutError(err)) {
      budget?.trip(
        HOST_CLASS_YOUTUBE_SEARCH,
        `search did not finish within ${Math.round(capTimeoutMs(budget, 10_000) / 1000)}s`
      );
      return {
        candidates: [],
        fetchReady: false,
        note: 'YouTube search timed out (hang); circuit breaker tripped for googleapis.com this run.',
      };
    }
    if (ytSearchEligible) {
      const fb = await searchYouTubeViaYtDlp({
        query, maxResults: maxResultsEarly,
        spawnImpl: params.spawnImpl, sourcingBudget: budget,
      });
      if (fb.candidates.length > 0) {
        return {
          candidates: fb.candidates,
          fetchReady: false,
          note: `YouTube Data API search failed (${errNote83(err)}). ${fb.note}`,
        };
      }
    }
    return {
      candidates: [],
      fetchReady: false,
      note: `YouTube search failed (${errNote83(err)}).`,
    };
  }
}


const PREMISE_STOP = new Set(['the','a','an','and','or','of','to','in','on','for','with','your','you','is','are','how','why','what','this','that','from','into','over','under']);
function premiseTokens(text: string): string[] {
  const clean = cleanText83(text, VIDEO_MAX_QUERY_CHARS);
  if (!clean) return [];
  return Array.from(new Set(clean.toLowerCase().replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter((w)=>w.length>2 && w.length<=40 && !PREMISE_STOP.has(w)))).slice(0, 40);
}
/**
 * Batch 10 premise title-match expansion. B9 sourced no premise clip in
 * either live run: one search query, exact-token title ranking, nothing
 * above threshold. The fix widens the SEARCH (more queries, synonym /
 * stem / concrete-noun / shorts variants) and the title RANKING
 * (stem + narrow synonym-cluster concept matching) — it does not lower
 * the bar: a candidate still needs >=2 distinct premise concepts in its
 * title/channel, and the batch 9 vision gate remains the only route to
 * premise credit. Clusters are deliberately narrow and domain-bound,
 * mirroring hookGuard's freshness clusters, so an unrelated title still
 * ranks [].
 */
const PREMISE_SYNONYM_CLUSTERS: readonly (readonly string[])[] = [
  ['money', 'cash', 'savings', 'saving', 'save', 'bank', 'account', 'balance', 'deposit', 'idle', 'yield', 'interest', 'inflation', 'finance', 'financial', 'invest', 'investing', 'investment', 'fund', 'funds', 'income', 'salary', 'earn', 'earning', 'return', 'returns', 'price', 'prices', 'cost', 'rupee', 'rupees', 'dollar', 'dollars'],
  ['debt', 'loan', 'credit', 'emi', 'borrow', 'borrowing', 'repayment'],
  ['rent', 'landlord', 'tenant', 'housing', 'lease', 'deposit'],
  ['tax', 'taxes', 'gst', 'deduction', 'filing'],
  ['job', 'career', 'salary', 'hiring', 'interview', 'resume', 'work'],
  ['business', 'sales', 'customer', 'customers', 'revenue', 'profit', 'startup'],
  ['fitness', 'gym', 'workout', 'muscle', 'weight', 'diet', 'protein', 'running'],
  ['skin', 'skincare', 'acne', 'sunscreen', 'serum', 'face'],
  ['study', 'exam', 'exams', 'student', 'students', 'college', 'marks', 'syllabus'],
  ['lose', 'losing', 'lost', 'loss', 'dying', 'dies', 'shrinking', 'shrinks', 'draining', 'leaking', 'wasting', 'waste'],
  ['raise', 'raised', 'hike', 'hiked', 'increase', 'increased', 'expensive'],
  ['phone', 'smartphone', 'mobile', 'screen', 'app'],
  // Batch 15A: comedy/food/travel clusters (batch 14 remaining #8 —
  // premise synonyms were finance/fitness/study only, so a comedy,
  // food or travel premise could only match titles verbatim).
  // Deliberately visual-first ordering: buildPremiseSearchQueries
  // picks the first cluster mate as the synonym query term, so the
  // head of each cluster is what frame one should SHOW (reaction /
  // cooking / walking), not a presenter format. No finance vocabulary
  // (money/cost/price/budget) in any of the three — a food or travel
  // premise must never synonym-expand into finance grammar; the
  // >=2-concept title threshold and the vision gate are unchanged,
  // so wider vocabulary still cannot credit an unverified clip.
  // Presenter formats (standup/mukbang/vlog) are NOT cluster mates:
  // they are penalised markers / query exclusions below, never
  // search terms this expansion generates.
  ['reaction', 'funny', 'comedy', 'humour', 'humor', 'joke', 'jokes', 'laugh', 'laughing', 'skit', 'deadpan', 'awkward', 'relatable', 'punchline', 'silly', 'silence', 'waiting', 'roommate', 'office', 'family', 'friend', 'friends'],
  ['cooking', 'kitchen', 'dish', 'recipe', 'cook', 'meal', 'ingredients', 'pan', 'frying', 'baking', 'sizzling', 'crispy', 'creamy', 'fluffy', 'steam', 'taste', 'tasting', 'flavour', 'flavor', 'spicy', 'breakfast', 'lunch', 'dinner', 'snack', 'dessert', 'homemade', 'batter', 'dough', 'sauce'],
  ['walking', 'street', 'travel', 'trip', 'journey', 'destination', 'station', 'train', 'bus', 'flight', 'airport', 'beach', 'mountain', 'market', 'temple', 'road', 'map', 'ticket', 'queue', 'sunrise', 'sunset', 'village', 'backpacking', 'arrival', 'gate'],
];

/** Stem for concept matching: savings~saving~save, losing~lose. */
function premiseStem(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (;;) {
    const next = w.replace(/(ing|edly|ed|ies|es|s|e)$/, (m) => (m === 'ies' ? 'y' : ''));
    if (next === w || next.length < 3) break;
    w = next;
  }
  return w;
}

function premiseClusterOf(word: string): readonly string[] | null {
  const stem = premiseStem(word);
  for (const cluster of PREMISE_SYNONYM_CLUSTERS) {
    if (cluster.some((w) => premiseStem(w) === stem)) return cluster;
  }
  return null;
}

/** Readable base form for a search query (savings->saving, losing->lose). */
function premiseBaseForm(word: string): string {
  const irregular: Record<string, string> = {
    savings: 'saving', losing: 'lose', dying: 'dies', prices: 'price',
    taxes: 'tax', customers: 'customer', students: 'student',
    exams: 'exam', returns: 'return', funds: 'fund', bills: 'bill',
    groceries: 'grocery', shrinking: 'shrinks', draining: 'drain',
    leaking: 'leak', wasting: 'waste', earning: 'earn', investing: 'invest',
  };
  if (irregular[word]) return irregular[word];
  if (/ies$/.test(word) && word.length > 4) return `${word.slice(0, -3)}y`;
  if (/s$/.test(word) && word.length > 3 && !/ss$/.test(word)) return word.slice(0, -1);
  return word;
}

const PREMISE_QUERY_FILLER = new Set([
  'reasons', 'reason', 'ways', 'tips', 'mistakes', 'things', 'habits',
  'signs', 'secrets', 'shorts', 'video', 'explained', 'really', 'just',
]);

/**
 * Batch 10: the ordered premise search queries to try until one returns
 * title-ranked candidates. Deterministic, capped (default 5 — each is a
 * YouTube search call), deduped by token set:
 *   1. the caller's query, unchanged;
 *   2. concrete nouns first + premise core tokens (what frame one must
 *      SHOW, not what the hook says);
 *   3. synonym-expanded core (cluster mates of the premise concepts);
 *   4. stem/base-form core + #shorts (short-form titles name the premise
 *      in base forms: "saving", "lose");
 *   5. concrete nouns + #shorts.
 * Variants that collapse to an earlier query's token set are dropped,
 * so a query already rich in nouns/synonyms is not re-searched.
 */
/**
 * Batch 13C: presenter/disclaimer exclusion terms for premise search.
 * B11-live premise clip came from an advisory-firm channel — presenter
 * profile + in-clip disclaimer text, relevance 0.6 partial, hook 3.
 * YouTube search supports -term exclusion, so the FIRST query now
 * carries exclusions for talking-head formats; the plain caller query
 * stays in the list as a later fallback, so exclusion can never make
 * premise sourcing return nothing it would otherwise have found.
 */
export const PREMISE_QUERY_EXCLUSIONS =
  '-podcast -interview -webinar -lecture -presentation -keynote -panel -debate -disclaimer';

export function buildPremiseSearchQueries(params: {
  query: string;
  premiseText?: string;
  concreteNouns?: string[];
  maxQueries?: number;
}): string[] {
  const snap = pick83(params, ['query', 'premiseText', 'concreteNouns', 'maxQueries']);
  if (!snap) return [];
  params = snap;
  // Batch 83: bounded/screened query, premise and nouns — a
  // guarantee/phone 5k query never reaches the provider verbatim.
  const maxQueries = typeof params.maxQueries === 'number'
    && Number.isFinite(params.maxQueries)
    ? Math.min(5, Math.max(1, Math.floor(params.maxQueries))) : 5;
  const baseQuery = cleanText83(params.query, 200);
  const premiseText = cleanText83(params.premiseText ?? '', VIDEO_MAX_QUERY_CHARS);
  const rawNouns = snapArr83(params.concreteNouns) ?? [];
  const nouns = [...new Set(rawNouns.slice(0, 12)
    .map((n) => cleanText83(n, 40).toLowerCase())
    .filter((n) => n && /^[a-z0-9][a-z0-9 '-]*$/.test(n))
  )].slice(0, 4);
  const core = premiseTokens(`${premiseText} ${baseQuery}`)
    .filter((w) => !PREMISE_QUERY_FILLER.has(w) && !/^\d+$/.test(w))
    .slice(0, 6);
  const queries: string[] = [];
  const seenTokenSets = new Set<string>();
  const push = (words: string[]) => {
    const cleaned = [...new Set(words.map((w) => w.trim()).filter(Boolean))].slice(0, 24); // batch 13C: room for exclusion terms
    if (cleaned.length === 0) return;
    const joined = cleaned.join(' ');
    if (joined.length > 240 || isScreenedText(joined)) return;
    const key = [...cleaned].map((w) => w.toLowerCase()).sort().join(' ');
    if (seenTokenSets.has(key)) return;
    seenTokenSets.add(key);
    queries.push(joined);
  };
  // Batch 13C: exclusion-first, plain caller query as fallback (the
  // token-set dedupe key includes the -terms, so both survive).
  if (baseQuery) push([...baseQuery.split(' ').slice(0, 12), ...PREMISE_QUERY_EXCLUSIONS.split(' ')]);
  if (baseQuery) push(baseQuery.split(' ').slice(0, 12));
  if (nouns.length > 0) push([...nouns, ...core.filter((w) => !nouns.includes(w))]);
  // Synonym expansion: first cluster mate not already in the core, per
  // core concept, anchored by the concrete nouns so the search stays
  // visual. Skipped when no synonym actually adds a term.
  const synonyms: string[] = [];
  for (const word of core) {
    const cluster = premiseClusterOf(word);
    if (!cluster) continue;
    const mate = cluster.find(
      (w) => premiseStem(w) !== premiseStem(word) && !core.includes(w) && !synonyms.includes(w)
    );
    if (mate) synonyms.push(mate);
    if (synonyms.length >= 4) break;
  }
  if (synonyms.length > 0) push([...nouns, ...synonyms, ...core.slice(0, 2)]);
  if (core.length > 0) push([...core.map(premiseBaseForm), '#shorts']);
  if (nouns.length > 0) push([...nouns, '#shorts']);
  return queries.slice(0, maxQueries);
}

/**
 * Batch 7 premise ranking, batch 10 concept matching: title/channel
 * overlap with the hook premise by exact token, stem, or narrow
 * synonym cluster. Below threshold (>=2 premise concepts) returns []
 * — an unrelated clip is never credited as showing the premise.
 * Deterministic, disclosed score. Title ranking only finds candidates;
 * premise credit still requires the batch 9 vision gate.
 */
/**
 * Batch 13C: presenter/disclaimer markers in title or channel.
 * Advisory-firm channels, podcasts, lectures and explainer-talking
 * formats produce exactly the B11-live defect (presenter profile +
 * disclaimer overlay accepted as premise footage). Markers PENALISE
 * rank (0.5 each, capped 1.5) so a cleaner candidate with the same
 * concept overlap wins; they never exclude a candidate and never
 * lower the >=2-concept threshold — a penalised candidate is still
 * tried when nothing cleaner ranks, and the vision gate still decides.
 */
export const PREMISE_PRESENTER_MARKERS: readonly string[] = [
  'podcast', 'interview', 'webinar', 'lecture', 'presentation',
  'keynote', 'panel discussion', 'debate', 'disclaimer',
  'not financial advice', 'wealth management', 'financial group',
  'financial advisors', 'financial advisor', 'advisory', 'advisors',
  'capital management', 'masterclass', 'explained simply',
  'talking head', 'live stream', 'q&a', 'speech',
  // Batch 15A: comedy/food/travel presenter formats. A stand-up
  // special, mukbang or travel vlog is a presenter talking at the
  // camera, not the premise subject in frame one — same penalty
  // class as podcast/lecture above, still never an exclusion.
  'stand-up', 'standup', 'comedy special', 'stand-up special', 'roast', 'mukbang',
  'food review', 'taste test', 'travel vlog', 'vlog', 'guided tour',
];
export const PREMISE_MARKER_PENALTY_EACH = 0.5;
export const PREMISE_MARKER_PENALTY_CAP = 1.5;

export function premisePresenterMarkers(candidate: YouTubeCandidate): string[] {
  const snap = pick83(candidate, ['title', 'channelTitle']);
  if (!snap) return [];
  const hay = `${cleanText83(snap.title, 300)} ${cleanText83(snap.channelTitle, 100)}`.toLowerCase();
  return PREMISE_PRESENTER_MARKERS.filter((m) => hay.includes(m));
}

export function rankYouTubeCandidates(candidates: YouTubeCandidate[], premiseText: string, minOverlap = 2): Array<{candidate: YouTubeCandidate; overlap: number; matched: string[]; penalty: number; markers: string[]; score: number}> {
  const want = premiseTokens(premiseText);
  if (want.length === 0) return [];
  // Batch 83: minOverlap floors at 1 (a -5/NaN threshold passed
  // zero-overlap candidates); candidates bounded + validated.
  const floor = typeof minOverlap === 'number' && Number.isFinite(minOverlap)
    ? Math.max(1, Math.floor(minOverlap)) : 2;
  const rawCandidates = snapArr83(candidates) ?? [];
  const valid: YouTubeCandidate[] = [];
  for (const raw of rawCandidates.slice(0, VIDEO_RANK_MAX_CANDIDATES)) {
    const snap = pick83(raw as Record<string, unknown>, ['videoId', 'title', 'channelTitle', 'url']);
    if (!snap) continue;
    const title = cleanText83(snap.title, 300);
    const channelTitle = cleanText83(snap.channelTitle, 100);
    if (!title || typeof snap.videoId !== 'string' || !VIDEO_ID_RE.test(snap.videoId)
      || typeof snap.url !== 'string' || !isYouTubeUrl(snap.url)) continue;
    valid.push({ videoId: snap.videoId, title, channelTitle, url: snap.url });
  }
  return valid.map((candidate)=>{
    const hay = premiseTokens(`${candidate.title} ${candidate.channelTitle}`);
    // Batch 10: a premise concept matches a title token exactly, by stem
    // (savings~saving), or by narrow synonym cluster (savings~cash).
    // Each premise concept counts once however many title words match
    // it, so the >=2-concept threshold is unchanged — only the
    // vocabulary that can satisfy it widened. `matched` discloses
    // premise~title when the match was not the premise word itself.
    const matched: string[] = [];
    // Each title token is evidence for at most one premise concept:
    // "cash" cannot satisfy both savings and inflation.
    const usedHay = new Set<string>();
    const unmatched: string[] = [];
    for (const w of want) {
      const exact = hay.find((h) => h === w && !usedHay.has(h));
      const stemHit = exact ?? hay.find((h) => premiseStem(h) === premiseStem(w) && !usedHay.has(h));
      if (stemHit) {
        usedHay.add(stemHit);
        matched.push(stemHit === w ? w : `${w}~${stemHit}`);
      } else {
        unmatched.push(w);
      }
    }
    for (const w of unmatched) {
      const cluster = premiseClusterOf(w);
      if (!cluster) continue;
      const clusterStems = new Set(cluster.map(premiseStem));
      const hit = hay.find((h) => clusterStems.has(premiseStem(h)) && !usedHay.has(h));
      if (hit) {
        usedHay.add(hit);
        matched.push(`${w}~${hit}`);
      }
    }
    const markers = premisePresenterMarkers(candidate);
    const penalty = Math.min(
      PREMISE_MARKER_PENALTY_CAP,
      markers.length * PREMISE_MARKER_PENALTY_EACH
    );
    return {
      candidate,
      overlap: matched.length,
      matched,
      penalty,
      markers,
      score: matched.length - penalty,
    };
  }).filter((r)=>r.overlap>=Math.min(floor, Math.max(1,want.length)))
    // Batch 13C: penalised score first, raw overlap as tiebreak —
    // a clean 2-concept clip outranks a presenter 2-concept clip,
    // and a presenter 3-concept clip still outranks a clean 2 only
    // when its penalty is small.
    .sort((a,b)=>b.score-a.score || b.overlap-a.overlap);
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
  let customCaEnv = false;
  try {
    customCaEnv = Boolean(
      (typeof env?.SSL_CERT_FILE === 'string' && env.SSL_CERT_FILE.trim())
      || (typeof env?.SSL_CERT_DIR === 'string' && env.SSL_CERT_DIR.trim()));
  } catch { customCaEnv = false; }
  return platform === 'linux' || customCaEnv
    ? ['--compat-options', 'no-certifi']
    : [];
}

/**
 * yt-dlp arguments for one clip: <=720p mp4, ~25 MB, section-only when
 * the caller knows the needed seconds (16 Dec panel failure: a 1080p
 * merge format pulled a 54MB partial; --max-filesize does not bound
 * fragmented formats with unknown size, so format+section+socket
 * timeout+retries are all bounded here and size is watchdogged by
 * the caller). Pure function so tests can pin the arg array.
 */
export function buildYtDlpDownloadArgs(params: {
  url: string;
  outputTemplate: string;
  maxBytes?: number;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  /** Download only [sectionStartSec, +sectionDurationSec) seconds. */
  sectionStartSec?: number;
  sectionDurationSec?: number;
}): string[] {
  const snap = pick83(params, ['url', 'outputTemplate', 'maxBytes', 'platform', 'env', 'sectionStartSec', 'sectionDurationSec']);
  if (!snap) throw new Error('yt-dlp download params are corrupt (withheld); refused');
  params = snap;
  // Batch 83: option injection closed — url must be a validated
  // YouTube/Instagram https URL (a leading-dash --exec=... value
  // refuses), the output template a safe local .%(ext)s path,
  // and maxBytes finite, clamped to the 25MB cap (NaN/Infinity
  // refuse instead of becoming NaNM/InfinityM).
  if (typeof params.url !== 'string'
    || (!isYouTubeUrl(params.url) && !isInstagramReelUrl(params.url))) {
    throw new Error('yt-dlp download url is not a validated YouTube/Instagram URL (withheld); refused');
  }
  if (!isSafeLocalStagedPath(params.outputTemplate)
    || !params.outputTemplate.endsWith('.%(ext)s')
    || params.outputTemplate.split('%(ext)s').length !== 2
    || /%\((?!ext\))/.test(params.outputTemplate)
    || /(?:^|[\/])-[^\/]*$/.test(params.outputTemplate)) {
    throw new Error('yt-dlp output template is not a safe local .%(ext)s path (withheld); refused');
  }
  if (params.maxBytes !== undefined
    && (typeof params.maxBytes !== 'number' || !Number.isFinite(params.maxBytes)
      || params.maxBytes <= 0)) {
    throw new Error('yt-dlp maxBytes is corrupt (withheld); refused');
  }
  const cappedBytes = Math.min(
    params.maxBytes ?? MAX_VIDEO_DOWNLOAD_BYTES, MAX_VIDEO_DOWNLOAD_BYTES);
  const maxMb = Math.max(1, Math.round(cappedBytes / (1024 * 1024)));
  const secStart = params.sectionStartSec;
  const secDur = params.sectionDurationSec;
  const sectionOk = typeof secStart === 'number' && Number.isFinite(secStart)
    && secStart >= 0 && secStart <= VIDEO_MAX_START_SEC
    && typeof secDur === 'number' && Number.isFinite(secDur)
    && secDur > 0 && secDur <= CLIP_SECTION_MAX_SEC;
  if ((secStart !== undefined || secDur !== undefined) && !sectionOk) {
    throw new Error('yt-dlp section is corrupt (withheld); refused');
  }
  const fmt = (v: number) => v.toFixed(3).replace(/\.?0+$/, '');
  return [
    '--no-playlist',
    '--no-warnings',
    '--no-part',
    '--socket-timeout', '15',
    '--retries', '1',
    '--fragment-retries', '1',
    '--concurrent-fragments', '1',
    ...ytDlpTlsArgs(params.platform ?? process.platform, params.env ?? process.env),
    '--max-filesize',
    `${maxMb}M`,
    ...(sectionOk
      ? ['--download-sections', `*${fmt(secStart!)}-${fmt(secStart! + secDur!)}`]
      : []),
    '-f',
    'b[height<=720][ext=mp4]/bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720]/bv*[height<=720]+ba/b',
    '--merge-output-format',
    'mp4',
    '-o',
    params.outputTemplate,
    '--',
    params.url,
  ];
}

export async function probeDurationSec(
  filePath: string,
  spawnImpl: SpawnImpl = defaultSpawn,
  budget?: SourcingBudget
): Promise<number | null> {
  // Batch 83: safe local paths only — https:/--help never reach ffprobe.
  if (!isSafeLocalStagedPath(filePath) || typeof spawnImpl !== 'function') return null;
  try {
    const result = await spawnImpl(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', filePath],
      { timeoutMs: capTimeoutMs(budget, 30_000) }
    );
    const stdout = typeof result?.stdout === 'string' ? result.stdout.slice(0, 128) : '';
    const value = parseFloat(stdout.trim());
    return result?.code === 0 && Number.isFinite(value)
      && value > 0 && value <= VIDEO_MAX_PROBE_SEC ? value : null;
  } catch {
    return null;
  }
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
  /** Batch 7: start offset (premise clips skip intros/logos). */
  startSec?: number;
  spawnImpl?: SpawnImpl;
  probeImpl?: (filePath: string) => Promise<number | null>;
  /** Batch 12A: trim spawns are capped by the remaining sourcing budget. */
  sourcingBudget?: SourcingBudget;
}): Promise<TrimResult> {
  const snap = pick83(params, ['inputPath', 'outputPath', 'durationSec', 'startSec', 'spawnImpl', 'probeImpl', 'sourcingBudget']);
  // Batch 83: safe local paths + finite bounded times only — an
  // https input, --help path, -ss Infinity or -t NaN never reach
  // ffmpeg/ffprobe, and throw text is screened out of the note.
  if (!snap || !isSafeLocalStagedPath(snap.inputPath)) {
    return {
      ok: false, path: '', durationSec: null,
      note: 'Trim refused — input is not a safe local path (withheld); no clip kept.',
    };
  }
  params = snap;
  const spawnImpl = typeof params.spawnImpl === 'function' ? params.spawnImpl : defaultSpawn;
  const budget = params.sourcingBudget;
  const rawProbe = typeof params.probeImpl === 'function'
    ? params.probeImpl
    : ((f: string) => probeDurationSec(f, spawnImpl, budget));
  const probe = async (f: string): Promise<number | null> => {
    try {
      const v = await rawProbe(f);
      return typeof v === 'number' && Number.isFinite(v)
        && v > 0 && v <= VIDEO_MAX_PROBE_SEC ? v : null;
    } catch { return null; }
  };
  const durationOk = typeof params.durationSec === 'number'
    && Number.isFinite(params.durationSec)
    && params.durationSec > 0 && params.durationSec <= VIDEO_MAX_TRIM_SEC;
  const startRaw = params.startSec ?? 0;
  const startOk = typeof startRaw === 'number' && Number.isFinite(startRaw)
    && startRaw >= 0 && startRaw <= VIDEO_MAX_START_SEC;
  if (!durationOk || !startOk
    || !isSafeLocalStagedPath(params.outputPath)
    || !params.outputPath.endsWith('.mp4')
    || /(?:^|[\\/])-[^\\/]*$/.test(params.outputPath)) {
    return {
      ok: false, path: params.inputPath, durationSec: null,
      note: 'Trim refused — duration/start/output is corrupt (withheld) — whole clip kept.',
    };
  }
  const target = Math.max(0.5, params.durationSec);
  const startSec = startRaw;
  const fmtSec = (v: number): string => v.toFixed(3).replace(/\.?0+$/, '');
  const outputReady = (): boolean => {
    try {
      return fs.existsSync(params.outputPath)
        && fs.statSync(params.outputPath).size > 0;
    } catch { return false; }
  };
  try {
    const sourceDuration = await probe(params.inputPath);
    if (startSec === 0 && sourceDuration !== null && Math.abs(sourceDuration - target) <= 0.75) {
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
      ['-y', ...(startSec > 0 ? ['-ss', fmtSec(startSec)] : []), '-i', params.inputPath, '-t', fmtSec(target), '-c', 'copy', params.outputPath],
      { timeoutMs: capTimeoutMs(budget, 60_000) }
    );
    if (copy?.code === 0 && outputReady()) {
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
        '-y', ...(startSec > 0 ? ['-ss', fmtSec(startSec)] : []), '-i', params.inputPath, '-t', fmtSec(target),
        '-c:v', 'libx264', '-preset', 'veryfast', '-c:a', 'aac',
        params.outputPath,
      ],
      { timeoutMs: capTimeoutMs(budget, 180_000) }
    );
    if (reencode?.code === 0 && outputReady()) {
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
      note: `Trim failed (${errNote83(err)}) — whole clip kept.`,
      durationSec: null,
    };
  }
}

/* ------------------------------------------------------------------ */
/* Premise vision verification (batch 9)                               */
/* ------------------------------------------------------------------ */

/**
 * Max premise verifications per sourcing attempt. Each draws 1 call
 * from the shared vision lane (cap 3/day); 2 leaves stock vision a
 * call and stops a field of mismatched candidates draining the lane.
 */
export const PREMISE_VISION_MAX_CALLS = 2;
/** Frames sampled per premise clip for the one batched vision call. */
export const PREMISE_VISION_FRAME_COUNT = 3;

/**
 * YouTube downloading lane policy (blocker B, 15 Dec 2026):
 * OFF by default in BOTH modes. A default agency run is
 * reference-link only for YouTube — no search-download, no
 * premise clip, zero licence-unknown assets from this lane.
 * Personal mode is explicit opt-in too (it previously defaulted
 * on through the pipeline's `videoSourcing !== false` and the
 * rapid-list premise shape default). Only an exact boolean
 * `true` opt-in enables a download rung; an absent/false/
 * non-boolean choice stays off, and an explicit choice is
 * preserved as-is. A corrupt mode value (present but not
 * exactly 'personal'/'agency') fails closed: the lane stays
 * off even with an opt-in, and the mode reads agency-strict.
 * An omitted mode keeps the existing agency-default contract.
 *
 * Historical premise evidence (n=1, labelled): B11/B12 live run,
 * tight_words verdict_5 shape, premise clip vision-verified on
 * scene 1 + proof card combo — originality 2 -> 4 vs the B10
 * same-shape run without a premise clip (overall 5.8 -> 6.2;
 * script variance confounds, one run each, hook stayed 3 — a
 * lead, not a law). That evidence now only justifies OFFERING
 * the opt-in on rapid-list stance shapes; it never turns the
 * downloading lane on by itself. Quota budget disclosed
 * wherever the opt-in surfaces: premise verification draws at
 * most PREMISE_VISION_MAX_CALLS (2) calls from the shared
 * vision lane (default cap 3/day; vision is a capped lane and
 * can never draw the protected generation/critique reserve),
 * quota-first before stock vision. Licence stays unknown,
 * human approval is the control, and an unverified premise
 * clip is still never credited.
 */
export const PREMISE_DEFAULT_EVIDENCE_NOTE =
  'Premise-clip evidence (n=1): B11/B12 live tight_words verdict_5 run with a vision-verified premise clip + proof card scored originality 4 vs 2 for the B10 same-shape run without one (overall 5.8 -> 6.2; script variance confounds, hook stayed 3). The downloading lane is nevertheless off by default in agency and personal mode; that evidence only justifies offering the explicit opt-in.';
export const PREMISE_QUOTA_BUDGET_NOTE =
  `Premise quota budget: at most ${PREMISE_VISION_MAX_CALLS} vision-lane call(s) per run for premise verification (shared vision lane, default cap 3/day, spent quota-first before stock vision; the protected generation/critique reserve is never drawn by vision). Quota-blocked or unverified premise sourcing falls back disclosed — no premise credit.`;

export type YouTubeDownloadLaneMode = 'personal' | 'agency';

export interface YouTubeDownloadLaneDecision {
  enabled: boolean;
  /** Resolved mode: exact 'personal' stays personal; omitted/corrupt reads agency. */
  mode: YouTubeDownloadLaneMode;
  /** True when a mode value was supplied but was not exactly personal/agency. */
  corruptMode: boolean;
  source: 'explicit_opt_in' | 'explicit_off' | 'opt_in_required' | 'corrupt_mode';
  reason: string;
}

/**
 * Single gate for every YouTube downloading rung (generic
 * per-scene and premise). `explicit` must be the creator's own
 * opt-in for this run — never a shape/brain/default inference.
 */
export function resolveYouTubeDownloadLane(params: {
  mode?: unknown;
  explicit?: unknown;
}): YouTubeDownloadLaneDecision {
  const rawMode = params?.mode;
  const corruptMode =
    rawMode !== undefined && rawMode !== null
    && rawMode !== 'personal' && rawMode !== 'agency';
  const mode: YouTubeDownloadLaneMode = rawMode === 'personal' ? 'personal' : 'agency';
  if (corruptMode) {
    return {
      enabled: false, mode, corruptMode, source: 'corrupt_mode',
      reason: 'mode value is corrupt (not exactly personal/agency) — YouTube downloading lane fails closed (reference-link only), opt-in not honoured until the mode resolves cleanly',
    };
  }
  if (params?.explicit === true) {
    return {
      enabled: true, mode, corruptMode, source: 'explicit_opt_in',
      reason: `creator explicitly opted in to YouTube clip downloading for this ${mode} run (licence unknown, human approval is the control)`,
    };
  }
  if (params?.explicit === false) {
    return {
      enabled: false, mode, corruptMode, source: 'explicit_off',
      reason: `creator explicitly turned YouTube clip downloading off for this ${mode} run (reference-link only)`,
    };
  }
  return {
    enabled: false, mode, corruptMode, source: 'opt_in_required',
    reason: `no explicit opt-in — YouTube downloading lane is off by default in ${mode} mode (reference-link only; licence-unknown clips are never downloaded by default)`,
  };
}

export interface PremiseDefaultDecision {
  defaultOn: boolean;
  reason: string;
  quotaNote: string;
  evidenceNote: string;
}

/**
 * Shape-based premise default: always OFF now (blocker B).
 * Rapid-list stance shapes (verdict_5/two_tier/classic_terse)
 * are where the n=1 evidence suggests offering the opt-in;
 * the shape itself never enables downloading.
 */
export function premiseClipDefaultForShape(shape: {
  rapidListEnabled?: boolean;
  variant?: string | null;
  mode?: unknown;
}): PremiseDefaultDecision {
  const variant = shape?.variant ?? null;
  const stanceShape =
    variant === 'verdict_5' || variant === 'two_tier' || variant === 'classic_terse';
  const lane = resolveYouTubeDownloadLane({ mode: shape?.mode });
  return {
    defaultOn: false,
    reason: lane.corruptMode
      ? lane.reason
      : stanceShape || shape?.rapidListEnabled
        ? `rapid-list stance shape${variant ? ` (${variant})` : ''} — premise clip is offered as an explicit opt-in (n=1 evidence) but defaults OFF in ${lane.mode} mode; no download without the creator turning it on`
        : `premise clip defaults OFF in ${lane.mode} mode — explicit opt-in required before any YouTube download`,
    quotaNote: PREMISE_QUOTA_BUDGET_NOTE,
    evidenceNote: PREMISE_DEFAULT_EVIDENCE_NOTE,
  };
}

/**
 * Premise hook resolution: enabled ONLY on the creator's exact
 * explicit opt-in in a cleanly resolved mode. Absent choice,
 * explicit off, non-boolean choice and corrupt mode all stay
 * off — the brain/shape can suggest, never download.
 */
export function resolvePremiseClipHook(params: {
  explicit?: boolean | null;
  rapidListEnabled?: boolean;
  variant?: string | null;
  mode?: unknown;
}): PremiseDefaultDecision & {
  enabled: boolean;
  source: 'explicit' | 'opt_in_required' | 'corrupt_mode';
} {
  const decision = premiseClipDefaultForShape(params);
  const lane = resolveYouTubeDownloadLane({ mode: params?.mode, explicit: params?.explicit });
  if (lane.corruptMode) {
    return { ...decision, enabled: false, source: 'corrupt_mode', reason: lane.reason };
  }
  if (typeof params?.explicit === 'boolean') {
    return {
      ...decision,
      enabled: lane.enabled,
      source: 'explicit',
      reason: lane.reason,
    };
  }
  return { ...decision, enabled: false, source: 'opt_in_required' };
}
const MAX_FRAME_BYTES = 1_200_000;

export interface PremiseVerification {
  status:
    | 'verified'
    | 'rejected_mismatch'
    | 'unverified_quota'
    | 'unverified_unavailable'
    | 'not_applicable';
  relevance?: number;
  match?: 'premise' | 'partial' | 'none';
  visibleSubjects?: string[];
  reason?: string;
  /** Vision-lane calls spent on premise verification in this attempt. */
  callsUsed: number;
  /** Concrete nouns the frames were checked against. */
  concreteNouns: string[];
  /** True when nouns were derived from premise text (none supplied). */
  nounsDerived: boolean;
  quotaDisclosure?: string;
  /**
   * Batch 11A hook-stake score from the SAME premise vision call
   * (premise text contains the hook). No second vision call is spent
   * to score scene 1 against the hook stake.
   */
  hookVisualMatch?: {
    relevance: number;
    match: 'premise' | 'partial' | 'none';
    accepted: boolean;
    source: 'premise_vision';
  };
  /** Provider attempts made for the last candidate (batch 18: at most 1). */
  providerAttempts?: number;
  /**
   * Batch 18: always false — a provider 429 never retries (ears-lane
   * discipline, batch 17). Kept on the record so older run records
   * and readers keep parsing.
   */
  retriedAfter429?: boolean;
}

/**
 * @deprecated Batch 18: premise vision no longer retries after a
 * provider 429 (same discipline as ears, batch 17 — the spend is
 * already counted and a retry burns the lane it just exhausted).
 * Kept exported for compatibility; nothing reads it.
 */
export const PREMISE_VISION_429_BACKOFF_MS = 3_000;

/**
 * Provider rate-limit / quota-exhausted detection (batch 11A).
 * Batch 18: used to NAME the failure in the run record; a 429 earns
 * no retry on any key/model, exactly like the ears lane.
 */
export function isProvider429Error(err: unknown): boolean {
  let message = '';
  let status: unknown;
  try {
    message = err instanceof Error ? err.message.slice(0, 500) : '';
    status = (err as { status?: unknown; code?: unknown } | null)?.status ??
      (err as { code?: unknown } | null)?.code;
  } catch { return false; }
  if (status === 429 || status === '429') return true;
  return /\b429\b|RESOURCE_EXHAUSTED|rate.?limit|quota.*(exhaust|exceed)|too many requests/i.test(message);
}

/**
 * Samples up to PREMISE_VISION_FRAME_COUNT frames (start / middle / end)
 * from the clip that would actually render, via ffmpeg arg arrays.
 * Returns [] on any failure — the caller treats that as unverified,
 * never as a pass. Temp files are always cleaned up.
 */
export async function sampleClipFrames(params: {
  filePath: string;
  durationSec: number | null;
  spawnImpl?: SpawnImpl;
  maxFrames?: number;
  /** Batch 12A: frame-sampling spawns capped by remaining budget. */
  sourcingBudget?: SourcingBudget;
}): Promise<Array<{ mimeType: string; dataBase64: string }>> {
  const snap = pick83(params, ['filePath', 'durationSec', 'spawnImpl', 'maxFrames', 'sourcingBudget']);
  if (!snap || !isSafeLocalStagedPath(snap.filePath)) return [];
  params = snap;
  const spawnImpl = typeof params.spawnImpl === 'function' ? params.spawnImpl : defaultSpawn;
  const maxFrames = typeof params.maxFrames === 'number'
    && Number.isFinite(params.maxFrames)
    ? Math.min(PREMISE_VISION_FRAME_COUNT, Math.max(1, Math.floor(params.maxFrames)))
    : PREMISE_VISION_FRAME_COUNT;
  if (params.durationSec !== null && params.durationSec !== undefined
    && (typeof params.durationSec !== 'number'
      || !Number.isFinite(params.durationSec)
      || params.durationSec <= 0 || params.durationSec > VIDEO_MAX_PROBE_SEC)) {
    return [];
  }
  const duration = params.durationSec && params.durationSec > 0 ? params.durationSec : 2.5;
  const fractions = maxFrames === 1 ? [0.5] : [0.12, 0.5, 0.88].slice(0, maxFrames);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-premise-frames-'));
  const frames: Array<{ mimeType: string; dataBase64: string }> = [];
  try {
    for (let i = 0; i < fractions.length; i++) {
      const seekSec = Math.max(0, Math.min(duration - 0.05, duration * fractions[i]));
      const outPath = path.join(tmpDir, `frame-${i}.jpg`);
      const result = await spawnImpl(
        'ffmpeg',
        [
          '-y', '-v', 'error',
          ...(seekSec > 0 ? ['-ss', seekSec.toFixed(2)] : []),
          '-i', params.filePath,
          '-frames:v', '1',
          '-vf', 'scale=360:-2',
          '-q:v', '5',
          outPath,
        ],
        { timeoutMs: capTimeoutMs(params.sourcingBudget, 15_000) }
      );
      if (result?.code !== 0 || !fs.existsSync(outPath)) continue;
      const buf = fs.readFileSync(outPath);
      if (buf.byteLength < 512 || buf.byteLength > MAX_FRAME_BYTES) continue;
      frames.push({ mimeType: 'image/jpeg', dataBase64: buf.toString('base64') });
    }
  } catch {
    return [];
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  return frames;
}

/** Content tokens of the premise, used as nouns when none are supplied. */
export function derivePremiseNouns(premiseText: string): string[] {
  return premiseTokens(premiseText).filter((w) => !/^\d+$/.test(w) && !['reasons','ways','steps','things','tips'].includes(w)).slice(0, 6);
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

export async function downloadClipWithYtDlp(params: {
  ytDlpPath: string;
  url: string;
  destPath: string;
  spawnImpl?: SpawnImpl;
  /** Batch 12A: deadline budget + circuit breaker for this download. */
  sourcingBudget?: SourcingBudget;
  sectionStartSec?: number;
  sectionDurationSec?: number;
  /** Test seam: shrink the 60s hard cap. Production callers omit. */
  maxDownloadMs?: number;
}): Promise<{
  ok: boolean;
  note: string;
  timedOut?: boolean;
  deadlineExhausted?: boolean;
  /** Batch 14E: a file already existed at the destination before download. */
  reusedExistingFile?: boolean;
}> {
  const snap = pick83(params, ['ytDlpPath', 'url', 'destPath', 'spawnImpl', 'sourcingBudget', 'sectionStartSec', 'sectionDurationSec', 'maxDownloadMs']);
  if (!snap
    || typeof snap.ytDlpPath !== 'string'
    || !(snap.ytDlpPath === 'yt-dlp' || isSafeLocalStagedPath(snap.ytDlpPath))
    || typeof snap.url !== 'string'
    || (!isYouTubeUrl(snap.url) && !isInstagramReelUrl(snap.url))
    || !isSafeLocalStagedPath(snap.destPath)
    || !snap.destPath.endsWith('.mp4')) {
    return { ok: false, note: 'Download refused — url/destination/binary is corrupt (withheld).' };
  }
  params = snap;
  const spawnImpl = typeof params.spawnImpl === 'function' ? params.spawnImpl : defaultSpawn;
  const budget = params.sourcingBudget;
  if (budget?.isTripped(HOST_CLASS_YOUTUBE_DOWNLOAD)) {
    return {
      ok: false,
      note: 'Download skipped — youtube-download (googlevideo via yt-dlp) timed out earlier this run (circuit breaker).',
    };
  }
  if (budget?.exhausted()) {
    budget.noteExhausted('before a YouTube clip download');
    return {
      ok: false,
      deadlineExhausted: true,
      note: 'Download skipped — sourcing deadline budget exhausted.',
    };
  }
  fs.mkdirSync(path.dirname(params.destPath), { recursive: true });
  // Batch 14E: destination names are deterministic (scene+videoId /
  // shortcode), so a file from an earlier run can already sit here.
  // It must never be silently accepted as this run's download.
  const existedBefore = fs.existsSync(params.destPath);
  let args: string[];
  try {
    args = buildYtDlpDownloadArgs({
      url: params.url,
      outputTemplate: params.destPath.replace(/\.mp4$/, '.%(ext)s'),
      sectionStartSec: params.sectionStartSec,
      sectionDurationSec: params.sectionDurationSec,
    });
  } catch {
    return { ok: false, note: 'Download refused — section is corrupt (withheld).' };
  }
  // 16 Dec: hard cap 60s/clip (was 180s), further capped by budget.
  const hardCap = typeof params.maxDownloadMs === 'number'
    && Number.isFinite(params.maxDownloadMs) && params.maxDownloadMs > 0
    ? Math.min(params.maxDownloadMs, CLIP_DOWNLOAD_MAX_MS) : CLIP_DOWNLOAD_MAX_MS;
  const timeoutMs = Math.max(1, capTimeoutMs(budget, hardCap));
  const startedAt = Date.now();
  const stem = path.basename(params.destPath).replace(/\.mp4$/, '');
  const dir = path.dirname(params.destPath);
  const partialBytes = (): number => {
    let total = 0;
    try {
      for (const f of fs.readdirSync(dir)) {
        if (f.startsWith(stem)) {
          try { total += fs.statSync(path.join(dir, f)).size; } catch { /* racing */ }
        }
      }
    } catch { /* dir gone */ }
    return total;
  };
  const cleanupPartials = () => {
    // Remove this download's partial/oversize artefacts; a file that
    // existed before is kept only when it was not overwritten class
    // (.part/.ytdl/fragment files are always this run's debris).
    try {
      for (const f of fs.readdirSync(dir)) {
        if (!f.startsWith(stem)) continue;
        const isDebris = /\.(part|ytdl)$/i.test(f) || /\.f\d+\./.test(f);
        if (isDebris || !existedBefore) {
          try { fs.rmSync(path.join(dir, f), { force: true }); } catch { /* best effort */ }
        }
      }
    } catch { /* best effort */ }
  };
  const controller = new AbortController();
  let oversize = false;
  const sizeWatch = setInterval(() => {
    if (!existedBefore && partialBytes() > MAX_VIDEO_DOWNLOAD_BYTES) {
      oversize = true;
      controller.abort();
    }
  }, 500);
  sizeWatch.unref?.();
  let result: Awaited<ReturnType<SpawnImpl>>;
  try {
    // Race the spawn itself: even a spawn that ignores its timeout
    // (grandchildren holding pipes, 16 Dec) cannot block past cap.
    result = await Promise.race([
      spawnImpl(params.ytDlpPath, args, { timeoutMs, signal: controller.signal }),
      new Promise<never>((_, reject) => {
        const t = setTimeout(() => {
          controller.abort();
          reject(Object.assign(new Error('clip download hard timeout'), { code: 'CLIP_TIMEOUT' }));
        }, timeoutMs);
        t.unref?.();
      }),
    ]);
  } catch (err) {
    clearInterval(sizeWatch);
    cleanupPartials();
    if (oversize) {
      return { ok: false, note: 'Download aborted — partial exceeded the 25 MB cap; partial cleaned up, falling back disclosed.' };
    }
    if ((err as { code?: string })?.code === 'CLIP_TIMEOUT') {
      budget?.trip(HOST_CLASS_YOUTUBE_DOWNLOAD,
        `clip download did not finish within ${Math.round(timeoutMs / 1000)}s (hard cap)`);
      return {
        ok: false, timedOut: true,
        note: `Download timed out after ${Math.round(timeoutMs / 1000)}s (hard cap); partial cleaned up, circuit breaker tripped, falling back disclosed.`,
      };
    }
    return { ok: false, note: `Download failed (${errNote83(err)}).` };
  }
  clearInterval(sizeWatch);
  if (oversize) {
    cleanupPartials();
    return { ok: false, note: 'Download aborted — partial exceeded the 25 MB cap; partial cleaned up, falling back disclosed.' };
  }
  if (!result || typeof result.code !== 'number') {
    return { ok: false, note: 'Download failed (detail withheld).' };
  }
  const elapsedMs = Date.now() - startedAt;
  // Hang detection: defaultSpawn flags its own timeout kill. For an
  // injected spawn without the flag, a failure that consumed the
  // full timeout is the same hang class; a fast non-zero exit is an
  // ordinary failure and must not trip the breaker.
  const timedOut =
    result.timedOut === true ||
    (result.code !== 0 && timeoutMs > 0 && elapsedMs >= timeoutMs - 250);
  if (timedOut) {
    budget?.trip(
      HOST_CLASS_YOUTUBE_DOWNLOAD,
      `clip download did not finish within ${Math.round(timeoutMs / 1000)}s (hung host, e.g. googlevideo egress)`
    );
    cleanupPartials();
    return {
      ok: false,
      timedOut: true,
      note: `Download timed out after ${Math.round(timeoutMs / 1000)}s (hang, not an ordinary failure); partial cleaned up, circuit breaker tripped for youtube-download this run.`,
    };
  }
  // Batch 14E: a non-zero yt-dlp exit is a failed download even when
  // a (stale or partial) file sits at the destination. Previously the
  // exit code was ignored and any verifiable file was accepted.
  if (result.code !== 0) {
    const tail = safeScreenedText(
      typeof result.stderr === 'string'
        ? result.stderr.trim().split('\n').slice(-2).join(' ') : '',
      200, '');
    cleanupPartials();
    return {
      ok: false,
      note:
        `Download failed (yt-dlp exit ${result.code})${tail ? `: ${tail}` : ''}; partial cleaned up.` +
        (existedBefore
          ? ' A pre-existing file at the destination was NOT reused as this download.'
          : ''),
    };
  }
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
    const tail = safeScreenedText(
      typeof result.stderr === 'string'
        ? result.stderr.trim().split('\n').slice(-2).join(' ') : '',
      200, '');
    return { ok: false, note: `Download failed${tail ? `: ${tail}` : ''}.` };
  }
  const verification = verifyDownloadedVideo(params.destPath);
  if (!verification.ok) {
    cleanupPartials();
    return { ok: false, note: `Downloaded file failed verification (${verification.reason}); partial cleaned up.` };
  }
  if (verification.bytes > MAX_VIDEO_DOWNLOAD_BYTES) {
    cleanupPartials();
    return { ok: false, note: 'Downloaded clip exceeds the 25 MB cap; removed, falling back disclosed.' };
  }
  return {
    ok: true,
    reusedExistingFile: existedBefore,
    note: existedBefore
      ? 'Downloaded and verified on disk (a file already existed at the destination for this clip; yt-dlp exited cleanly and the on-disk file was re-verified).'
      : 'Downloaded and verified on disk.',
  };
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
  /** Batch 33: injectable DNS resolver / pinned connector for YouTube search (tests). */
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
  apiKey?: string;
  /** Skip the lazy yt-dlp download (tests). */
  allowYtDlpDownload?: boolean;
  /** Override the yt-dlp download directory (tests). */
  ytDlpBinDir?: string;
  /**
   * Batch 9 premise vision verification injectables (tests). Default:
   * real Gemini vision caller + shared quota budget vision lane +
   * ffmpeg frame sampling. No test may reach the defaults.
   */
  premiseVisionCaller?: VisionModelCaller;
  premiseQuotaSpend?: () => { allowed: boolean; disclosure: string };
  premiseFrameSampler?: (params: {
    filePath: string;
    durationSec: number | null;
  }) => Promise<Array<{ mimeType: string; dataBase64: string }>>;
  /** Set false only in tests of the pre-batch-9 title-only path. */
  premiseVisionVerification?: boolean;
  /** @deprecated Batch 18: 429 never retries; accepted and ignored. */
  premiseRetryDelayMs?: number;
  /** @deprecated Batch 18: 429 never retries; accepted and ignored. */
  premiseSleep?: (ms: number) => Promise<void>;
  /**
   * Batch 12A sourcing deadline + circuit breaker. The pipeline
   * passes a child of the shared total budget (premise <=90s,
   * per-scene YouTube <=60s, all sourcing <=240s). Standalone
   * callers get a fresh premise/per-scene budget by default.
   */
  sourcingBudget?: SourcingBudget;
}

/**
 * Batch 15A scene-1 generic-YouTube hook score. Before this, a
 * generic (non-premise) YouTube clip on scene 1 shipped unscored
 * and the post-sourcing hook visual match always replaced it with
 * the designed hook card — the download was wasted and a genuinely
 * matching clip could never keep scene 1. Now the first downloaded
 * generic candidate for scene 1 is vision-scored against the hook
 * text with the SAME machinery and floors as premise verification
 * (verifyPremiseFrames: clear match >= 0.45, partial >= 0.65 batch
 * 13C floor, presenter/slide frames capped partial <= 0.5 in the
 * prompt), at most ONE vision call, drawn from the capped vision
 * lane (reserve protected — vision can never draw it). Kept only
 * when accepted; rejected or unscored (quota-blocked, no frames,
 * no key, provider error) returns no asset so scene 1 hook-cards
 * honestly instead of shipping unknown footage. No premise credit
 * is claimed either way: this is a hook-match score, licence stays
 * unknown, human approval is the control.
 */
export const SCENE1_GENERIC_HOOK_VISION_MAX_CALLS = 1;
export interface Scene1GenericHookScore {
  status: 'kept' | 'rejected_hook_card' | 'unscored_hook_card';
  /** Vision relevance when scored; null when unscored. */
  relevance: number | null;
  match?: 'premise' | 'partial' | 'none';
  visibleSubjects?: string[];
  /** Vision-lane calls spent (0 or 1, never more). */
  callsUsed: number;
  reason: string;
  quotaDisclosure?: string;
}

export interface VideoSourcingResult {
  asset: AssetProvenance | null;
  note: string;
  premiseMatch?: 'premise' | 'partial' | 'none';
  matchedTerms?: string[];
  /** Batch 9: how the premise clip was (or was not) vision-verified. */
  premiseVerification?: PremiseVerification;
  /** Batch 15A: scene-1 generic hook score, when hookScoreText was supplied. */
  hookVisualScore?: Scene1GenericHookScore;
}

/**
 * The YouTube rung for one scene: search, try the top candidates in order,
 * download, trim to pacing, record provenance. Returns asset=null with a
 * plain note when anything is unavailable — the caller then falls through
 * to the next rung (text card). Never throws.
 *
 * Batch 9 premise mode: a title-matched candidate is NOT accepted on
 * title terms alone (B7 shipped a felt squirrel that way). Sampled
 * frames of the trimmed clip are vision-checked against the premise +
 * concrete nouns before acceptance, drawing 1 call per candidate from
 * the shared vision quota lane (max PREMISE_VISION_MAX_CALLS per
 * attempt, spent before the call). Mismatch rejects the candidate and
 * the next ranked candidate is tried; quota-capped / unavailable /
 * unparseable verification rejects disclosed and falls back (asset
 * null) — a title-matched-only clip is never shipped as verified, and
 * premise credit is given only to a vision-verified clip.
 *
 * Batch 10 premise mode searches buildPremiseSearchQueries' expanded
 * set (concrete nouns / synonyms / stem base forms / #shorts) until a
 * query returns title-ranked candidates; the title threshold and the
 * vision gate are unchanged, so wider searching cannot credit an
 * unverified clip.
 */
export async function sourceYouTubeClipForScene(params: {
  workspace: CreatorWorkspace;
  sceneNumber: number;
  query: string;
  durationSec: number;
  deps?: VideoSourcingDeps;
  /** Batch 7 premise mode: rank by premise overlap, threshold, skip intro. */
  premiseText?: string;
  premiseStartSec?: number;
  /** Batch 9: scene concrete nouns the premise frames must show. */
  concreteNouns?: string[];
  /**
   * Batch 15A generic mode, scene 1 only: hook text the downloaded
   * clip's frames are vision-scored against (one call max, premise
   * floors). Ignored in premise mode (that call already scores the
   * hook stake) and on scenes other than 1. Absent = legacy
   * unscored generic behaviour for direct callers; stockMedia
   * always supplies it for scene 1.
   */
  hookScoreText?: string;
}): Promise<VideoSourcingResult> {
  const snap = pick83(params, ['workspace', 'sceneNumber', 'query', 'durationSec', 'deps', 'premiseText', 'premiseStartSec', 'concreteNouns', 'hookScoreText']);
  if (!snap || !snap.workspace || typeof snap.workspace !== 'object'
    || !Number.isInteger(snap.sceneNumber) || snap.sceneNumber < 1 || snap.sceneNumber > 100
    || typeof snap.durationSec !== 'number' || !Number.isFinite(snap.durationSec)
    || snap.durationSec <= 0 || snap.durationSec > VIDEO_MAX_TRIM_SEC
    || !cleanText83(snap.query, 200)) {
    return { asset: null, note: 'YouTube sourcing refused — scene/query/duration is corrupt (withheld); falling through disclosed.' };
  }
  params = snap;
  params.query = cleanText83(params.query, 200);
  if (params.premiseText !== undefined) {
    params.premiseText = cleanText83(params.premiseText, VIDEO_MAX_QUERY_CHARS) || undefined;
  }
  if (params.hookScoreText !== undefined) {
    params.hookScoreText = cleanText83(params.hookScoreText, VIDEO_MAX_QUERY_CHARS) || undefined;
  }
  if (params.premiseStartSec !== undefined
    && (typeof params.premiseStartSec !== 'number'
      || !Number.isFinite(params.premiseStartSec)
      || params.premiseStartSec < 0 || params.premiseStartSec > VIDEO_MAX_START_SEC)) {
    params.premiseStartSec = 2;
  }
  const deps = (params.deps && typeof params.deps === 'object' ? params.deps : {}) as VideoSourcingDeps;
  const premiseMode = Boolean(params.premiseText);
  const suppliedNouns = (snapArr83(params.concreteNouns) ?? [])
    .slice(0, 12)
    .map((n) => cleanText83(n, 40))
    .filter(Boolean);
  const concreteNouns = suppliedNouns.length
    ? suppliedNouns.slice(0, 6)
    : premiseMode
      ? derivePremiseNouns(params.premiseText!)
      : [];
  const nounsDerived = premiseMode && suppliedNouns.length === 0;
  // Batch 12A: one deadline for the whole attempt (searches +
  // candidate downloads + trim + vision), not per call. Callers in
  // the pipeline pass a child of the shared total sourcing budget;
  // standalone premise/per-scene calls get their own cap so they
  // can never stack hangs unbounded either.
  const budget =
    deps.sourcingBudget ??
    createSourcingBudget({
      budgetMs: premiseMode
        ? SOURCING_PREMISE_BUDGET_MS
        : SOURCING_PER_SCENE_YOUTUBE_BUDGET_MS,
      label: premiseMode ? 'premise sourcing' : `scene ${params.sceneNumber} YouTube sourcing`,
    });
  /** Append unconsumed breaker/deadline disclosures to a return note. */
  const withBudgetNotes = (note: string): string => {
    const notes = budget.consumeNotes();
    return notes.length ? `${note} ${notes.join(' ')}` : note;
  };
  let premiseCallsUsed = 0;
  const verification = (
    partial: Partial<PremiseVerification> & { status: PremiseVerification['status'] }
  ): PremiseVerification => ({
    callsUsed: premiseCallsUsed,
    concreteNouns,
    nounsDerived,
    ...partial,
  });
  try {
    // Batch 12A entry guard: an already-spent deadline or a tripped
    // download host class means no probe/search/download is started
    // at all — fall through disclosed (hook card / text card).
    if (budget.isTripped(HOST_CLASS_YOUTUBE_DOWNLOAD)) {
      return {
        asset: null,
        note: withBudgetNotes(
          `Scene ${params.sceneNumber}: YouTube sourcing skipped — youtube-download (googlevideo via yt-dlp) timed out earlier this run (circuit breaker); falling through to the next rung disclosed, no footage credit claimed.`
        ),
      };
    }
    if (budget.exhausted()) {
      budget.noteExhausted(`before scene ${params.sceneNumber} YouTube sourcing`);
      return {
        asset: null,
        note: withBudgetNotes(
          `Scene ${params.sceneNumber}: YouTube sourcing skipped — sourcing deadline budget exhausted; falling through to the next rung disclosed, no footage credit claimed.`
        ),
      };
    }
    const ytDlp = await ensureYtDlp({
      spawnImpl: deps.spawnImpl,
      fetchImpl: deps.fetchImpl,
      allowDownload: deps.allowYtDlpDownload ?? true,
      binDir: deps.ytDlpBinDir,
      sourcingBudget: budget,
    });
    if (!ytDlp.available || !ytDlp.path) {
      return { asset: null, note: withBudgetNotes(`Scene ${params.sceneNumber}: ${ytDlp.note}`) };
    }
    // Batch 10 premise title-match: try the expanded query set
    // (concrete nouns, synonyms, stem/base forms, #shorts) until one
    // returns title-ranked candidates. B9's single query matched
    // nothing in either live run. The >=2-concept title threshold and
    // the vision gate below are unchanged; searching wider only finds
    // candidates for the gate to judge. Non-premise sourcing keeps the
    // single caller query.
    const searchQueries = premiseMode
      ? buildPremiseSearchQueries({
          query: params.query,
          premiseText: params.premiseText,
          concreteNouns,
        })
      : [params.query];
    const pool: YouTubeCandidate[] = [];
    const seenVideoIds = new Set<string>();
    const queriesTried: string[] = [];
    let searchNote: string | undefined;
    let searchTransportDisclosure: string | undefined;
    let ordered: Array<{ candidate: YouTubeCandidate; matched: string[]; overlap: number; penalty?: number; markers?: string[] }> = [];
    let rankedViaQuery: string | null = null;
    for (const searchQuery of searchQueries) {
      // Batch 12A: stop stacking searches once the deadline is spent
      // or the search host class has hung once this run.
      if (budget.exhausted()) {
        budget.noteExhausted('during premise/YouTube searches');
        break;
      }
      if (budget.isTripped(HOST_CLASS_YOUTUBE_SEARCH)) break;
      queriesTried.push(searchQuery);
      const { candidates, note, transportDisclosure } = await searchYouTubeCandidates({
        query: searchQuery,
        apiKey: deps.apiKey,
        fetchImpl: deps.fetchImpl,
        pinnedResolver: deps.pinnedResolver,
        pinnedConnector: deps.pinnedConnector,
        sourcingBudget: budget,
      });
      if (note) searchNote = note;
      if (transportDisclosure) searchTransportDisclosure = transportDisclosure;
      for (const candidate of candidates) {
        if (!seenVideoIds.has(candidate.videoId)) {
          seenVideoIds.add(candidate.videoId);
          pool.push(candidate);
        }
      }
      if (premiseMode) {
        const ranked = rankYouTubeCandidates(pool, params.premiseText!);
        if (ranked.length > 0) {
          ordered = ranked;
          rankedViaQuery = searchQuery;
          break;
        }
      }
      // A missing key fails every query identically; do not burn the
      // remaining searches re-discovering it.
      if (note && /YOUTUBE_API_KEY is not set/.test(note)) break;
    }
    const searchTransportNote = searchTransportDisclosure ? ` ${searchTransportDisclosure}` : '';
    const premiseSearchNote = (premiseMode
      ? ` Premise search tried ${queriesTried.length} quer${queriesTried.length === 1 ? 'y' : 'ies'} (${queriesTried.map((q) => `"${q}"`).join(', ')})${rankedViaQuery ? `; title-ranked candidates found via "${rankedViaQuery}"` : ''}.`
      : '') + searchTransportNote;
    if (pool.length === 0) {
      return {
        asset: null,
        note: withBudgetNotes(
          `Scene ${params.sceneNumber}: ${searchNote ?? 'YouTube search returned no candidates.'}${premiseSearchNote}`
        ),
      };
    }
    if (premiseMode) {
      if (!ordered.length) {
        return {
          asset: null,
          premiseMatch: 'none',
          matchedTerms: [],
          premiseVerification: verification({ status: 'not_applicable' }),
          note: withBudgetNotes(
            `Scene ${params.sceneNumber}: premise clip not sourced — no YouTube candidate title matched the premise "${safeScreenedText(params.premiseText, 80, '[withheld]')}" above threshold; unrelated clip not credited.${premiseSearchNote}`
          ),
        };
      }
    } else {
      ordered = pool.map((candidate) => ({ candidate, matched: [], overlap: 0 }));
    }
    const mediaDir = path.join(DATA_ROOT, params.workspace.id, 'media');
    const failures: string[] = [];
    let candidatesTried = 0;
    let reusedExistingNote = '';
    let lastVerification: PremiseVerification | undefined;
    for (const entry of ordered.slice(0, 3)) {
      // Batch 12A: deadline spent or download host class hung once
      // -> stop trying further candidates, fall through disclosed.
      // Ordinary download failures below still try the next candidate.
      if (budget.isTripped(HOST_CLASS_YOUTUBE_DOWNLOAD)) {
        failures.push('further candidates skipped: youtube-download circuit breaker tripped');
        break;
      }
      if (budget.exhausted()) {
        budget.noteExhausted('before trying further YouTube candidates');
        failures.push('further candidates skipped: sourcing deadline budget exhausted');
        break;
      }
      const candidate = entry.candidate;
      const matchedTerms = entry.matched;
      candidatesTried += 1;
      const fileName = `youtube-scene${params.sceneNumber}-${candidate.videoId}.mp4`;
      const destPath = path.join(mediaDir, fileName);
      const sectionStartSec = params.premiseText ? (params.premiseStartSec ?? 2) : 0;
      const download = await downloadClipWithYtDlp({
        ytDlpPath: ytDlp.path,
        url: candidate.url,
        destPath,
        spawnImpl: deps.spawnImpl,
        sourcingBudget: budget,
        sectionStartSec,
        sectionDurationSec: Math.min(CLIP_SECTION_MAX_SEC, params.durationSec + 1),
      });
      if (download.reusedExistingFile) {
        reusedExistingNote = ` ${download.note}`;
      }
      if (!download.ok) {
        failures.push(`${candidate.videoId}: ${download.note}`);
        // A hang (breaker tripped) or a spent deadline ends the
        // candidate stack; an ordinary failure tries the next one.
        if (download.timedOut || download.deadlineExhausted) break;
        continue;
      }
      const trimmedPath = path.join(mediaDir, `youtube-scene${params.sceneNumber}-${candidate.videoId}-trim.mp4`);
      const trim = await trimClipToDuration({
        inputPath: destPath,
        outputPath: trimmedPath,
        durationSec: params.durationSec,
        startSec: 0, // section download already starts at premise offset
        spawnImpl: deps.spawnImpl,
        sourcingBudget: budget,
      });

      // ── Batch 15A scene-1 generic hook score ────────────────────
      // Generic (non-premise) scene-1 candidate: score its frames
      // against the hook before acceptance, one vision call max.
      // Rejected/unscored returns asset null immediately — trying
      // the next candidate would either ship it unscored (the old
      // always-hook-carded waste) or spend a second call. Files are
      // removed so the rejected clip cannot be picked up later.
      let hookScore: Scene1GenericHookScore | undefined;
      let hookScoreNote = '';
      const hookScoreMode =
        !premiseMode &&
        params.sceneNumber === 1 &&
        Boolean(params.hookScoreText?.trim());
      if (hookScoreMode) {
        const hookNouns = suppliedNouns.length
          ? suppliedNouns.slice(0, 6)
          : derivePremiseNouns(params.hookScoreText!);
        const failHookScore = (
          score: Scene1GenericHookScore
        ): VideoSourcingResult => {
          for (const f of [trim.path, destPath]) {
            try {
              fs.rmSync(f, { force: true });
            } catch {
              /* best effort */
            }
          }
          return {
            asset: null,
            hookVisualScore: score,
            note: withBudgetNotes(
              `Scene 1: generic YouTube candidate "${safeScreenedText(candidate.title, 80, '[withheld]')}" ` +
                (score.status === 'rejected_hook_card'
                  ? `vision-scored against the hook and REJECTED (match ${score.match}, relevance ${score.relevance?.toFixed(2)}; floors: clear match >= 0.45, partial >= 0.65; saw: ${(score.visibleSubjects ?? []).join(', ') || 'unrelated subject'})`
                  : `not vision-scored (${score.reason})`) +
                `; scene 1 falls to the designed hook card instead of unscored/weak footage. ` +
                `${score.callsUsed} vision call(s) spent (max ${SCENE1_GENERIC_HOOK_VISION_MAX_CALLS}); ` +
                'no premise credit claimed, licence unknown either way, human approval is the control.' +
                (score.quotaDisclosure ? ` ${score.quotaDisclosure}` : '')
            ),
          };
        };
        const sampler =
          deps.premiseFrameSampler ??
          ((args: { filePath: string; durationSec: number | null }) =>
            sampleClipFrames({ ...args, spawnImpl: deps.spawnImpl, sourcingBudget: budget }));
        const frames = await sampler({
          filePath: trim.path,
          durationSec: trim.durationSec,
        }).catch(() => []);
        if (frames.length === 0) {
          return failHookScore({
            status: 'unscored_hook_card',
            relevance: null,
            callsUsed: 0,
            reason: 'could not sample frames from the downloaded clip; vision quota not spent',
          });
        }
        if (!deps.premiseVisionCaller) {
          const { resolveGoogleKeyPrimary } = await import('./multiLlm');
          if (!resolveGoogleKeyPrimary()) {
            return failHookScore({
              status: 'unscored_hook_card',
              relevance: null,
              callsUsed: 0,
              reason: 'no Google API key configured for hook vision scoring; vision quota not spent',
            });
          }
        }
        if (budget.exhausted()) {
          budget.noteExhausted('before scene-1 generic hook vision scoring');
          return failHookScore({
            status: 'unscored_hook_card',
            relevance: null,
            callsUsed: 0,
            reason: 'sourcing deadline budget exhausted before hook vision scoring; vision quota not spent',
          });
        }
        // Capped vision lane: trySpend('vision') can never draw the
        // protected generation/critique reserve. Counted before the
        // call; exactly one attempt, no 429 retry (one-call max).
        const spend = deps.premiseQuotaSpend
          ? deps.premiseQuotaSpend()
          : getSharedQuotaBudget().trySpend('vision');
        if (!spend.allowed) {
          return failHookScore({
            status: 'unscored_hook_card',
            relevance: null,
            callsUsed: 0,
            reason: 'shared vision quota lane capped for today; hook vision not attempted (reserve protected for generation/critique)',
            quotaDisclosure: spend.disclosure,
          });
        }
        let verdict: PremiseVisionVerdict | null = null;
        let visionError = '';
        try {
          verdict = await raceWithBudget(
            verifyPremiseFrames({
              images: frames,
              premiseText: params.hookScoreText!,
              concreteNouns: hookNouns,
              callModel: deps.premiseVisionCaller,
            }),
            budget,
            'scene-1 generic hook vision scoring'
          );
        } catch (err) {
          visionError = errNote83(err, 200);
        }
        if (!verdict) {
          return failHookScore({
            status: 'unscored_hook_card',
            relevance: null,
            callsUsed: 1,
            reason: visionError
              ? `hook vision call failed (${visionError.slice(0, 120)}); no retry — one-call max`
              : 'hook vision reply unparseable',
            quotaDisclosure: spend.disclosure,
          });
        }
        if (!verdict.accepted) {
          return failHookScore({
            status: 'rejected_hook_card',
            relevance: verdict.relevance,
            match: verdict.match,
            visibleSubjects: verdict.visibleSubjects,
            callsUsed: 1,
            reason: verdict.reason,
            quotaDisclosure: spend.disclosure,
          });
        }
        hookScore = {
          status: 'kept',
          relevance: verdict.relevance,
          match: verdict.match,
          visibleSubjects: verdict.visibleSubjects,
          callsUsed: 1,
          reason: verdict.reason,
          quotaDisclosure: spend.disclosure,
        };
        hookScoreNote =
          ` Scene-1 generic clip vision-scored against the hook and KEPT (match ${verdict.match}, relevance ${verdict.relevance.toFixed(2)}; floors: clear match >= 0.45, partial >= 0.65; saw ${verdict.visibleSubjects.join(', ') || 'hook subject'}; 1 vision call from the capped vision lane, reserve untouched). ` +
          'Hook-match score only — no premise credit claimed.';
      }

      // ── Batch 9 premise vision gate ──────────────────────────────
      let premiseMatch: 'premise' | 'partial' | 'none' | undefined = premiseMode
        ? entry.overlap >= 3
          ? 'premise'
          : 'partial'
        : undefined;
      let verifiedNote = '';
      if (premiseMode && deps.premiseVisionVerification !== false) {
        const rejectAndContinue = (
          v: PremiseVerification,
          failure: string
        ): 'continue' | 'stop' => {
          lastVerification = v;
          failures.push(failure);
          // Rejected premise files are removed so an unverified clip
          // cannot be picked up later as if it were sourced material.
          for (const f of [trim.path, destPath]) {
            try {
              fs.rmSync(f, { force: true });
            } catch {
              /* best effort */
            }
          }
          return v.status === 'rejected_mismatch' &&
            premiseCallsUsed < PREMISE_VISION_MAX_CALLS
            ? 'continue'
            : 'stop';
        };

        if (premiseCallsUsed >= PREMISE_VISION_MAX_CALLS) {
          const v = verification({
            status: 'unverified_quota',
            reason: `premise vision verification budget for this attempt exhausted (${PREMISE_VISION_MAX_CALLS} calls); further candidates not checked`,
          });
          rejectAndContinue(v, `${candidate.videoId}: premise vision budget exhausted`);
          break;
        }
        const sampler =
          deps.premiseFrameSampler ??
          ((args: { filePath: string; durationSec: number | null }) =>
            sampleClipFrames({ ...args, spawnImpl: deps.spawnImpl, sourcingBudget: budget }));
        const frames = await sampler({
          filePath: trim.path,
          durationSec: trim.durationSec,
        }).catch(() => []);
        if (frames.length === 0) {
          const v = verification({
            status: 'unverified_unavailable',
            reason: 'could not sample frames from the downloaded clip (ffmpeg unavailable or clip unreadable)',
          });
          if (rejectAndContinue(v, `${candidate.videoId}: premise frames could not be sampled`) === 'stop') break;
          continue;
        }
        if (!deps.premiseVisionCaller) {
          // No key = verification cannot run; do not burn vision quota
          // on a call that cannot happen (same rule as stock vision).
          const { resolveGoogleKeyPrimary } = await import('./multiLlm');
          if (!resolveGoogleKeyPrimary()) {
            const v = verification({
              status: 'unverified_unavailable',
              reason: 'no Google API key configured for premise vision verification',
            });
            rejectAndContinue(v, `${candidate.videoId}: premise vision unavailable (no key)`);
            break;
          }
        }
        // Batch 11A quota-first + 429 discipline. This spend is the
        // run's FIRST vision-lane spend: the premise rung runs before
        // the stock loop (stock vision) in sourceRealVisualsForScenes
        // and the eyes lane runs after sourcing, so nothing in the run
        // can starve premise verification. Batch 18: a provider 429
        // earns NO retry (ears discipline, batch 17) — the spend is
        // already counted, and the batch-11A backoff retry burned a
        // second vision call against the lane that just refused.
        // One attempt per candidate, reserved before the call; any
        // failure path rejects disclosed with no premise credit.
        if (budget.exhausted()) {
          // Batch 12A: do not spend vision quota on a call the
          // sourcing deadline cannot wait for; reject disclosed,
          // no premise credit (scene 1 -> hook card path).
          budget.noteExhausted('before premise vision verification');
          const v = verification({
            status: 'unverified_unavailable',
            reason: 'sourcing deadline budget exhausted before premise vision verification; vision quota not spent',
            providerAttempts: 0,
          });
          rejectAndContinue(v, `${candidate.videoId}: premise vision skipped (sourcing deadline)`);
          break;
        }
        const spendVision = () =>
          deps.premiseQuotaSpend
            ? deps.premiseQuotaSpend()
            : getSharedQuotaBudget().trySpend('vision');
        let spend = spendVision();
        if (!spend.allowed) {
          const v = verification({
            status: 'unverified_quota',
            reason: 'shared vision quota lane capped for today; premise vision not attempted (quota-first ordering cannot create quota)',
            quotaDisclosure: spend.disclosure,
            providerAttempts: 0,
          });
          rejectAndContinue(v, `${candidate.videoId}: premise vision skipped for quota`);
          break;
        }
        let verdict: PremiseVisionVerdict | null = null;
        let visionError = '';
        let providerAttempts = 0;
        const retriedAfter429 = false;
        {
          // Count before the call: a failed/429 call may still burn quota.
          premiseCallsUsed += 1;
          providerAttempts += 1;
          try {
            verdict = await raceWithBudget(
              verifyPremiseFrames({
                images: frames,
                premiseText: params.premiseText!,
                concreteNouns,
                callModel: deps.premiseVisionCaller,
              }),
              budget,
              'premise vision verification'
            );
            visionError = '';
          } catch (err) {
            verdict = null;
            visionError = errNote83(err, 200);
            if (isProvider429Error(err)) {
              visionError += ' — HTTP 429/RESOURCE_EXHAUSTED: no retry on any key or model, spend already counted, disclosed';
            }
          }
        }
        if (!verdict) {
          const v = verification({
            status: 'unverified_unavailable',
            reason: visionError
              ? `premise vision call failed after ${providerAttempts} provider attempt(s) (${visionError.slice(0, 200)})`
              : 'premise vision reply unparseable',
            quotaDisclosure: spend.disclosure,
            providerAttempts,
            retriedAfter429,
          });
          if (rejectAndContinue(v, `${candidate.videoId}: premise vision unverified`) === 'stop') break;
          continue;
        }
        if (!verdict.accepted) {
          const v = verification({
            status: 'rejected_mismatch',
            relevance: verdict.relevance,
            match: verdict.match,
            visibleSubjects: verdict.visibleSubjects,
            reason: verdict.reason,
            quotaDisclosure: spend.disclosure,
            hookVisualMatch: {
              relevance: verdict.relevance,
              match: verdict.match,
              accepted: false,
              source: 'premise_vision',
            },
            providerAttempts,
            retriedAfter429,
          });
          const action = rejectAndContinue(
            v,
            `${candidate.videoId}: premise frames rejected by vision (relevance ${verdict.relevance}, saw: ${verdict.visibleSubjects.join(', ') || 'unrelated subject'})`
          );
          if (action === 'stop') break;
          continue;
        }
        premiseMatch = verdict.match === 'premise' ? 'premise' : 'partial';
        lastVerification = verification({
          status: 'verified',
          relevance: verdict.relevance,
          match: verdict.match,
          visibleSubjects: verdict.visibleSubjects,
          reason: verdict.reason,
          quotaDisclosure: spend.disclosure,
          hookVisualMatch: {
            relevance: verdict.relevance,
            match: verdict.match,
            accepted: true,
            source: 'premise_vision',
          },
          providerAttempts,
          retriedAfter429,
        });
        verifiedNote =
          ` Premise frames vision-verified against [${concreteNouns.join(', ')}]${nounsDerived ? ' (nouns derived from premise text; no scene nouns supplied)' : ''}: ` +
          `match ${verdict.match}, relevance ${verdict.relevance}, saw ${verdict.visibleSubjects.join(', ') || 'premise subject'} (${premiseCallsUsed} vision call(s) drawn from the shared vision lane, spent quota-first before stock-vision/eyes). ` +
          'The same call scores scene 1 against the hook stake; no second vision call spent.';
      }

      const finalName = path.basename(trim.path);
      const asset = buildThirdPartyAsset({
        creatorId: params.workspace.id,
        title: candidate.title,
        sourceLabel: 'YouTube Video',
        sourcePageUrl: candidate.url,
        creatorCredit: candidate.channelTitle,
        fileName: finalName,
        durationSec: trim.durationSec,
        tags: params.premiseText
          ? [
              'youtube_video',
              'third_party_reference',
              'premise_clip',
              ...(lastVerification?.status === 'verified'
                ? ['premise_vision_verified']
                : []),
            ]
          : [
              'youtube_video',
              'third_party_reference',
              // Batch 15A: hook-scored is NOT premise-verified; the
              // distinct tag keeps premise credit honest.
              ...(hookScore?.status === 'kept' ? ['hook_vision_scored'] : []),
            ],
      });
      params.workspace.materials.unshift(asset);
      return {
        asset,
        premiseMatch,
        matchedTerms,
        premiseVerification: premiseMode
          ? (lastVerification ?? verification({ status: 'not_applicable' }))
          : undefined,
        hookVisualScore: hookScore,
        note: withBudgetNotes(
          params.premiseText
            ? `Scene ${params.sceneNumber}: premise clip sourced (${candidate.url}); title matched premise terms [${matchedTerms.join(', ')}] (${premiseMatch})${entry.markers?.length ? `; presenter/disclaimer title markers penalised in ranking [${entry.markers.join(', ')}] (-${entry.penalty ?? 0}) but no cleaner candidate outranked it` : ''}; licence unknown, human approval is the control, agency export will block on licence.${premiseSearchNote}${verifiedNote} ${trim.note}${reusedExistingNote}`
            : `Scene ${params.sceneNumber}: YouTube clip sourced (${candidate.url}); licence unknown, human approval is the control.${hookScoreNote} ${trim.note}${reusedExistingNote}${searchTransportNote}`
        ),
      };
    }
    if (premiseMode && lastVerification && lastVerification.status !== 'verified') {
      const v = lastVerification;
      const why =
        v.status === 'rejected_mismatch'
          ? `vision rejected the sampled frames (relevance ${v.relevance ?? '?'}, saw: ${(v.visibleSubjects ?? []).join(', ') || 'unrelated subject'}${v.reason ? `; ${v.reason}` : ''})`
          : v.status === 'unverified_quota'
            ? `premise vision verification skipped for quota (${v.quotaDisclosure ?? v.reason ?? 'vision lane capped'})`
            : `premise vision verification unavailable (${v.reason ?? 'unknown reason'})`;
      return {
        asset: null,
        premiseMatch: 'none',
        matchedTerms: [],
        premiseVerification: v,
        note: withBudgetNotes(
          `Scene ${params.sceneNumber}: premise clip NOT accepted — ${why}. ` +
            `Title-matched-only clip not shipped as verified; falling back disclosed (scene 1 must still pass the hook visual match or become a designed hook card — never irrelevant stock; no premise credit claimed). ` +
            `Checked against concrete nouns [${concreteNouns.join(', ')}]${nounsDerived ? ' (derived from premise text)' : ''}; ${premiseCallsUsed} vision call(s) used.${premiseSearchNote}`
        ),
      };
    }
    return {
      asset: null,
      note: withBudgetNotes(
        `Scene ${params.sceneNumber}: YouTube candidates could not be downloaded (tried ${candidatesTried} of ${ordered.length} candidate(s)${ordered.length > 3 ? '; attempt cap is 3 per scene, remaining candidates not tried' : ''}: ${failures.slice(0, 2).join('; ')}${failures.length > 2 ? `; +${failures.length - 2} more failure(s)` : ''}).${searchTransportNote}`
      ),
    };
  } catch (err) {
    return {
      asset: null,
      note: withBudgetNotes(
        `Scene ${params.sceneNumber}: YouTube sourcing failed (${errNote83(err)}).`
      ),
    };
  }
}


/**
 * Batch 7 premise-hook entry point (scene 1). Batch 9: concreteNouns
 * (scene 1's nouns) are what the sampled frames are vision-checked
 * against; when the caller cannot supply them they are derived from
 * the premise text and disclosed as derived.
 */
export async function sourcePremiseClipForHook(params: {
  workspace: CreatorWorkspace;
  query: string;
  hookText: string;
  durationSec: number;
  deps?: VideoSourcingDeps;
  concreteNouns?: string[];
}): Promise<VideoSourcingResult> {
  return sourceYouTubeClipForScene({
    workspace: params.workspace,
    sceneNumber: 1,
    query: params.query,
    durationSec: params.durationSec,
    deps: params.deps,
    premiseText: `${params.hookText} ${params.query}`,
    concreteNouns: params.concreteNouns,
  });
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
  const snap = pick83(params, ['workspace', 'url', 'trimToSec', 'deps']);
  if (!snap || !snap.workspace || typeof snap.workspace !== 'object') {
    throw new Error('Instagram clip input is corrupt (withheld); not recorded.');
  }
  params = snap;
  const url = typeof params.url === 'string' ? params.url.trim() : '';
  if (!isInstagramReelUrl(url)) {
    throw new Error(
      'That does not look like an Instagram reel URL. Paste a link like https://www.instagram.com/reel/<id>/ — Instagram sourcing is pasted-URL only (no public search API).'
    );
  }
  const deps = (params.deps && typeof params.deps === 'object' ? params.deps : {}) as VideoSourcingDeps;
  const ytDlp = await ensureYtDlp({
    spawnImpl: deps.spawnImpl,
    fetchImpl: deps.fetchImpl,
    allowDownload: deps.allowYtDlpDownload ?? true,
    binDir: deps.ytDlpBinDir,
    sourcingBudget: deps.sourcingBudget,
  });
  if (!ytDlp.available || !ytDlp.path) {
    throw new Error(safeScreenedText(ytDlp.note, 400, 'yt-dlp not available (detail withheld).'));
  }
  const shortcode = url.match(/\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]{1,64})/)?.[1] ?? 'clip';
  const mediaDir = path.join(DATA_ROOT, params.workspace.id, 'media');
  const fileName = `instagram-${shortcode}.mp4`;
  const destPath = path.join(mediaDir, fileName);
  const download = await downloadClipWithYtDlp({
    ytDlpPath: ytDlp.path,
    url,
    destPath,
    spawnImpl: deps.spawnImpl,
    sourcingBudget: deps.sourcingBudget,
    ...(params.trimToSec && params.trimToSec > 0
      ? { sectionStartSec: 0, sectionDurationSec: Math.min(CLIP_SECTION_MAX_SEC, params.trimToSec + 1) }
      : {}),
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
      sourcingBudget: deps.sourcingBudget,
    });
    finalPath = trim.path;
    durationSec = trim.durationSec ?? durationSec;
    trimNote = ` ${trim.note}`;
  }
  // Batch 14E: the trimmed file is what gets recorded; verify it
  // before building the asset (previously a bad trim output was
  // recorded with a success note).
  const finalVerification = verifyDownloadedVideo(finalPath);
  if (!finalVerification.ok) {
    throw new Error(
      `Instagram clip download produced an unverifiable file (${finalVerification.reason}); not recorded.`
    );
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
    note: `Instagram clip pulled from pasted URL; licence unknown, human approval is the control.${trimNote}${download.reusedExistingFile ? ` ${download.note}` : ''}`,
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
      : 'YouTube downloading available but OFF by default (agency and personal, reference-link only): per-scene/premise search + download runs only on explicit opt-in for the run, licence unknown, human approval is the control.';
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
