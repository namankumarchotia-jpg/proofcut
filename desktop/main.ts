/**
 * ProofCut desktop (Electron) main process — prototype.
 *
 * Starts the existing Express server as a child process on a loopback
 * port, opens it in a BrowserWindow with secure defaults, and exposes
 * a narrow preload bridge for native local-file work:
 *   openVideoFile / probeLocalFile / extractSegment / revealInFolder
 *   / encoderStatus / appInfo
 *
 * Batch 88 owner fixes (batch87 hunt item 1): updates install
 * only on the explicit restart approval (never on quit), one
 * extract at a time, update-check/open-dialog IPC is rate
 * limited, the handshake response is byte-capped, picked files
 * are extension/size re-checked before allowlisting, probe
 * output is screened, error logs carry codes only, the encoder
 * cache expires and invalidates on failure, createWindow cannot
 * double-spawn, and IPC senders must be the main window itself.
 *
 * Security: contextIsolation on, nodeIntegration off, sandbox on.
 * The renderer can only touch files the user picked in the native
 * dialog (DesktopPathAllowlist). No arbitrary path from web content.
 */
import { app, BrowserWindow, dialog, ipcMain, session, shell, type IpcMainInvokeEvent } from 'electron';
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DesktopPathAllowlist, validateSegment } from './allowlist';
import { encoderArgs, parseFfmpegEncoders, selectEncoder, type EncoderStatus } from './encoder';
import {
  MAX_CONCURRENT_EXTRACTS,
  MAX_HANDSHAKE_BYTES,
  OPEN_DIALOG_MIN_INTERVAL_MS,
  PICKED_IMAGE_EXTENSIONS,
  PICKED_VIDEO_EXTENSIONS,
  UPDATE_CHECK_IPC_MIN_INTERVAL_MS,
  ipcRateLimited,
  pickedFileAcceptable,
  screenProbeOutput,
  screenedErrorDetail,
} from './mainGuards';
import { autoUpdater } from 'electron-updater';
import {
  DESKTOP_TOKEN_COOKIE,
  filterChildEnv,
  isTrustedAppUrl,
  navigationDecision,
  parseDesktopPort,
  sanitizeExportBase,
  shouldBlockDevTools,
  verifyDesktopHandshake,
} from './security';
import {
  UPDATE_CHECK_INTERVAL_MS,
  UPDATE_FEED,
  initialUpdateState,
  reduceUpdate,
  shouldCheckForUpdate,
  updateDisabledReason,
  type UpdateEvent,
  type UpdateState,
} from './updater';

const PORT = parseDesktopPort(process.env.PROOFCUT_DESKTOP_PORT);
// Per-launch token: proves to the server that mutating /api calls come
// from this app window, and proves to us (HMAC handshake) that the
// process on PORT is our server, not a squatter. Never logged/persisted.
const DESKTOP_TOKEN = randomBytes(32).toString('base64url');
const allowlist = new DesktopPathAllowlist();
let serverChild: ChildProcess | null = null;
let encoderCache: EncoderStatus | null = null;
let encoderCacheAtMs = 0;
const ENCODER_CACHE_TTL_MS = 60_000;
let activeExtracts = 0;
let openDialogInFlight = false;
let lastOpenDialogAtMs: number | null = null;
let lastUpdateCheckIpcAtMs: number | null = null;

function appRoot(): string {
  // Dev: repo root (desktop/dist/main.cjs -> ../../). Packaged: app path.
  return app.isPackaged ? app.getAppPath() : path.resolve(__dirname, '..', '..');
}

function ffmpegBin(name: 'ffmpeg' | 'ffprobe'): string {
  // Packaged builds bundle FFmpeg under resources/ffmpeg (see docs).
  // Windows binaries carry .exe; per-arch subfolders win32-arm64 /
  // win32-x64 are checked before the flat layout so an ARM64 build
  // never picks up an x64 ffmpeg (and vice versa).
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  const base = path.join(process.resourcesPath ?? '', 'ffmpeg');
  const candidates = [
    path.join(base, `${process.platform}-${process.arch}`, exe),
    path.join(base, exe),
  ];
  if (app.isPackaged) {
    for (const bundled of candidates) if (fs.existsSync(bundled)) return bundled;
    // No bundled FFmpeg (free test build): fall back to a system
    // ffmpeg on PATH; encoderStatus/probe errors surface plainly.
    console.warn('[desktop] no bundled ffmpeg found, using system PATH ffmpeg');
  }
  return exe; // PATH lookup in dev / unbundled test build
}

/** Paths inside app.asar cannot be spawned/exec'd; builder unpacks them. */
function unpacked(p: string): string {
  return p.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
}

function startServer(): ChildProcess {
  const root = appRoot();
  const env = {
    ...filterChildEnv(process.env),
    PORT: String(PORT),
    PROOFCUT_DESKTOP: '1',
    PROOFCUT_DESKTOP_TOKEN: DESKTOP_TOKEN,
    NODE_ENV: app.isPackaged ? 'production' : (process.env.NODE_ENV ?? 'development'),
  };
  // Packaged: esbuild-bundled server (desktop/dist/server.cjs, asar-unpacked)
  // run with Electron's Node, cwd = userData so data/ is writable; the
  // server serves static files from ./dist, so link the unpacked dist in.
  let packagedCwd = root;
  if (app.isPackaged) {
    packagedCwd = app.getPath('userData');
    fs.mkdirSync(packagedCwd, { recursive: true });
    const distLink = path.join(packagedCwd, 'dist');
    const distTarget = unpacked(path.join(root, 'dist'));
    try {
      const existing = fs.lstatSync(distLink, { throwIfNoEntry: false });
      if (existing?.isSymbolicLink()) {
        // Refresh a stale link (e.g. after reinstall to a new folder)
        // instead of serving the previous install's UI forever.
        const current = path.resolve(packagedCwd, fs.readlinkSync(distLink));
        if (current !== path.resolve(distTarget)) {
          fs.unlinkSync(distLink);
          fs.symlinkSync(distTarget, distLink, process.platform === 'win32' ? 'junction' : 'dir');
        }
      } else if (!existing) {
        fs.symlinkSync(distTarget, distLink, process.platform === 'win32' ? 'junction' : 'dir');
      } else {
        console.warn('[desktop] userData/dist is a real folder; leaving it untouched');
      }
    } catch (err) {
      console.warn(
        `[desktop] could not link dist into userData (${screenedErrorDetail(err)})`,
      );
    }
  }
  const child = app.isPackaged
    ? spawn(process.execPath, [unpacked(path.join(__dirname, 'server.cjs'))], {
        cwd: packagedCwd,
        env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
        stdio: 'inherit',
      })
    : spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['tsx', 'server.ts'], {
        cwd: root,
        env,
        stdio: 'inherit',
      });
  child.on('exit', (code) => {
    if (code && code !== 0) console.error(`[desktop] server exited with code ${code}`);
  });
  return child;
}

function waitForServer(child: ChildProcess, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (!settled) {
        settled = true;
        fn();
      }
    };
    // Fail fast (port already taken, bundle broken) instead of
    // polling a dead child for the full timeout.
    child.once('exit', (code) =>
      finish(() =>
        reject(
          new Error(
            `ProofCut's local server stopped before it was ready (code ${code ?? 'unknown'}). ` +
              'Another copy of ProofCut may already be running.',
          ),
        ),
      ),
    );
    const attempt = () => {
      if (settled) return;
      // Identity handshake, not just "something answered": the server
      // must prove it holds this launch's token (HMAC of a fresh
      // nonce). A squatter on the fixed port fails here and the
      // window — with its preload bridge — never loads its page.
      const nonce = randomBytes(16).toString('hex');
      const req = http.get(
        `http://127.0.0.1:${PORT}/api/desktop/handshake?nonce=${nonce}`,
        (res) => {
          const chunks: Buffer[] = [];
          let totalBytes = 0;
          res.on('data', (c: Buffer) => {
            totalBytes += c.length;
            if (totalBytes > MAX_HANDSHAKE_BYTES) {
              // A port squatter streaming unbounded bytes: destroy
              // and fail closed instead of buffering into memory.
              req.destroy();
              finish(() =>
                reject(
                  new Error(
                    `Another app is already using ProofCut's local port (${PORT}), ` +
                      'so ProofCut will not open it. Close that app and try again.',
                  ),
                ),
              );
              return;
            }
            chunks.push(c);
          });
          res.on('end', () => {
            if (res.statusCode !== 200) return retry();
            let proof = '';
            try {
              proof = String(JSON.parse(Buffer.concat(chunks).toString('utf8')).proof ?? '');
            } catch {
              /* fall through to mismatch */
            }
            if (verifyDesktopHandshake(DESKTOP_TOKEN, nonce, proof)) {
              finish(resolve);
            } else {
              finish(() =>
                reject(
                  new Error(
                    `Another app is already using ProofCut's local port (${PORT}), ` +
                      'so ProofCut will not open it. Close that app and try again.',
                  ),
                ),
              );
            }
          });
        },
      );
      req.setTimeout(2_000, () => req.destroy(new Error('server probe timed out')));
      req.on('error', retry);
    };
    const retry = () => {
      if (settled) return;
      if (Date.now() > deadline) {
        finish(() => reject(new Error('ProofCut server did not start in time.')));
      } else {
        setTimeout(attempt, 400);
      }
    };
    attempt();
  });
}

function execFileP(
  file: string,
  args: string[],
  timeoutMs = 30_000,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { maxBuffer: 16 * 1024 * 1024, timeout: timeoutMs, killSignal: 'SIGKILL' },
      (err, stdout, stderr) => {
        if (err) reject(Object.assign(err, { stdout, stderr }));
        else resolve({ stdout: String(stdout), stderr: String(stderr) });
      },
    );
  });
}

/** Plain-language FFmpeg errors; raw stderr/paths stay in the log. */
function plainFfmpegError(err: unknown, action: string): Error {
  const code = (err as NodeJS.ErrnoException | null)?.code;
  // Screened log: error code only, never raw stderr/paths.
  console.error(`[desktop] ${action} failed (${screenedErrorDetail(err)})`);
  if (code === 'ENOENT') {
    return new Error(
      'FFmpeg was not found on this computer, so ProofCut cannot read or export local video yet. ' +
        'Install FFmpeg (or use a build with FFmpeg bundled), then try again.',
    );
  }
  if (code === 'ETIMEDOUT' || (err as { killed?: boolean } | null)?.killed) {
    return new Error(`That took too long and was stopped. Try a shorter segment.`);
  }
  return new Error(`ProofCut could not ${action}. The file may be damaged or in a format FFmpeg cannot read.`);
}

/**
 * Canonicalise a renderer-supplied path before the allowlist check:
 * symlinks are resolved, so swapping a picked file for a link to a
 * different file does not inherit the pick's permission.
 */
function canonicalAllowedFile(filePath: unknown): string {
  if (typeof filePath !== 'string' || !filePath) {
    throw new Error('Pick a file with \u201cOpen local video\u201d first.');
  }
  let canonical: string;
  try {
    canonical = fs.realpathSync(filePath);
    if (!fs.statSync(canonical).isFile()) throw new Error('not a file');
  } catch {
    throw new Error('That file could not be found any more. Pick it again with \u201cOpen local video\u201d.');
  }
  allowlist.assertAllowed(canonical);
  return canonical;
}

async function getEncoderStatus(): Promise<EncoderStatus> {
  if (encoderCache && Date.now() - encoderCacheAtMs < ENCODER_CACHE_TTL_MS) {
    return encoderCache;
  }
  encoderCache = null;
  try {
    const { stdout, stderr } = await execFileP(
      ffmpegBin('ffmpeg'),
      ['-hide_banner', '-encoders'],
      15_000,
    );
    const status = selectEncoder(process.platform, parseFfmpegEncoders(stdout + stderr));
    // Cache only a working result: if FFmpeg is installed later in
    // the session, the next check must see it without a restart.
    if (status.available.length) {
      encoderCache = status;
      encoderCacheAtMs = Date.now();
    }
    return status;
  } catch {
    encoderCache = null;
    return selectEncoder(process.platform, new Set<string>());
  }
}

async function probeFile(filePath: string) {
  let stdout: string;
  try {
    ({ stdout } = await execFileP(
      ffmpegBin('ffprobe'),
      [
        '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height',
        '-of', 'json', filePath,
      ],
      30_000,
    ));
  } catch (err) {
    throw plainFfmpegError(err, 'read that file');
  }
  let data: unknown;
  try {
    data = JSON.parse(stdout);
  } catch {
    throw plainFfmpegError(new Error('unreadable probe output'), 'read that file');
  }
  // Finite/bounded duration and dimensions, screened codec name:
  // corrupt probe values become null, never NaN/Infinity facts.
  return { path: filePath, ...screenProbeOutput(data) };
}

let updateState: UpdateState = initialUpdateState('0.0.0');
let mainWindow: BrowserWindow | null = null;

function setUpdateState(event: UpdateEvent): UpdateState {
  updateState = reduceUpdate(updateState, event);
  mainWindow?.webContents.send('proofcut:updateState', updateState);
  return updateState;
}

function disabledReason(): string | null {
  return updateDisabledReason({
    isPackaged: app.isPackaged,
    platform: process.platform,
    isAppImage: Boolean(process.env.APPIMAGE),
  });
}

async function checkForUpdates(force = false): Promise<UpdateState> {
  const disabled = disabledReason();
  if (disabled) return setUpdateState({ type: 'disabled', reason: disabled });
  if (!shouldCheckForUpdate(updateState, Date.now(), undefined, force)) return updateState;
  setUpdateState({ type: 'checking', at: Date.now() });
  try {
    await autoUpdater.checkForUpdates();
  } catch (err) {
    setUpdateState({
      type: 'error',
      message: err instanceof Error ? err.message.split('\n')[0] : 'no update feed reachable',
    });
  }
  return updateState;
}

/**
 * Mainstream auto-update: check on launch, re-check every 4 hours,
 * and install ONLY via the renderer's explicit "Restart to update"
 * approval — never on quit. Feed is GitHub Releases of the public
 * repo (package.json build.publish). Unsigned test builds update the
 * same way; integrity is the sha512 in latest.yml.
 */
function initAutoUpdate(): void {
  updateState = initialUpdateState(app.getVersion());
  const disabled = disabledReason();
  if (disabled) {
    setUpdateState({ type: 'disabled', reason: disabled });
    return;
  }
  // Explicit feed as well as package.json publish config: some targets
  // (zip) don't embed app-update.yml, and the updater must still work.
  autoUpdater.setFeedURL({ ...UPDATE_FEED });
  // Unsigned builds must not auto-download updates (Claude review):
  // check + notify only until code signing exists.
  autoUpdater.autoDownload = false;
  // Batch 88: a downloaded update must not install on quit. The
  // only install path is the renderer's explicit restart approval
  // (proofcut:installUpdate, gated on canRestartToUpdate), so the
  // human always chooses when the unsigned build is replaced.
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.on('update-available', (info) =>
    setUpdateState({ type: 'available', version: info.version }),
  );
  autoUpdater.on('update-not-available', () =>
    setUpdateState({ type: 'not-available', at: Date.now() }),
  );
  autoUpdater.on('download-progress', (progress) =>
    setUpdateState({ type: 'progress', percent: progress.percent }),
  );
  autoUpdater.on('update-downloaded', (info) =>
    setUpdateState({ type: 'downloaded', version: info.version }),
  );
  autoUpdater.on('error', (err) =>
    setUpdateState({
      type: 'error',
      message: err instanceof Error ? err.message.split('\n')[0] : 'update feed unreachable',
    }),
  );
  void checkForUpdates();
  setInterval(() => void checkForUpdates(), UPDATE_CHECK_INTERVAL_MS);
}

/**
 * IPC is only for our own loopback page, never a stray frame:
 * the sender must be the main window's webContents, in its main
 * frame, on the trusted loopback URL (URL alone is not enough).
 */
function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url ?? '';
  if (!mainWindow || mainWindow.isDestroyed()
    || event.sender !== mainWindow.webContents
    || event.senderFrame !== event.sender.mainFrame
    || !isTrustedAppUrl(url, PORT)) {
    throw new Error('That request did not come from the ProofCut app window.');
  }
}

function registerIpc(): void {
  ipcMain.handle('proofcut:openVideoFile', async (event) => {
    assertTrustedSender(event);
    // Dialog spam guard: one dialog at a time, rate limited.
    if (openDialogInFlight
      || ipcRateLimited(lastOpenDialogAtMs, Date.now(), OPEN_DIALOG_MIN_INTERVAL_MS)) {
      return null;
    }
    openDialogInFlight = true;
    lastOpenDialogAtMs = Date.now();
    let result: Electron.OpenDialogReturnValue;
    try {
      result = await dialog.showOpenDialog({
        title: 'Open a local video',
        properties: ['openFile'],
        filters: [
          { name: 'Video', extensions: [...PICKED_VIDEO_EXTENSIONS] },
          { name: 'Image', extensions: [...PICKED_IMAGE_EXTENSIONS] },
        ],
      });
    } finally {
      openDialogInFlight = false;
    }
    if (result.canceled || !result.filePaths[0]) return null;
    let picked: string;
    let sizeBytes: number;
    try {
      picked = fs.realpathSync(result.filePaths[0]);
      const stat = fs.statSync(picked);
      if (!stat.isFile()) throw new Error('not a file');
      sizeBytes = stat.size;
    } catch {
      throw new Error('That file could not be opened. Pick a video file and try again.');
    }
    // Re-check extension + size after the pick (the dialog filter
    // is a hint, not a guarantee) before allowlisting anything.
    if (!pickedFileAcceptable(path.basename(picked), sizeBytes)) {
      throw new Error(
        'That file is not a supported video or image, or it is too large. Pick a video file and try again.',
      );
    }
    allowlist.add(picked);
    return { path: picked, name: path.basename(picked), sizeBytes };
  });

  ipcMain.handle('proofcut:probeLocalFile', async (event, filePath: string) => {
    assertTrustedSender(event);
    return probeFile(canonicalAllowedFile(filePath));
  });

  ipcMain.handle(
    'proofcut:extractSegment',
    async (event, req: { path: string; startSec: number; endSec: number }) => {
      assertTrustedSender(event);
      // Concurrency cap: one ffmpeg extract at a time; parallel
      // requests are refused plainly instead of piling up 30-min
      // encodes. The slot is held for the whole handler.
      if (activeExtracts >= MAX_CONCURRENT_EXTRACTS) {
        throw new Error('An export is already running. Wait for it to finish, then try again.');
      }
      activeExtracts += 1;
      try {
        return await extractSegmentChecked(req);
      } finally {
        activeExtracts -= 1;
      }
    },
  );

  async function extractSegmentChecked(
    req: { path: string; startSec: number; endSec: number },
  ) {
    if (!req || typeof req !== 'object' || Array.isArray(req)
      || Object.keys(req).sort().join(',') !== 'endSec,path,startSec') {
      throw new Error('Pick a file and a segment first.');
    }
    const inputPath = canonicalAllowedFile(req.path);
    const probe = await probeFile(inputPath);
    if (!probe.videoCodec) {
      throw new Error('That file has no video track, so there is no segment to extract.');
    }
    const check = validateSegment(req, probe.durationSec);
    if (!check.ok) throw new Error(check.error);
    const status = await getEncoderStatus();
    if (!status.available.length || !status.selected) {
      throw new Error(
        'No H.264 encoder was found (FFmpeg missing or built without one), so ProofCut cannot export yet. ' +
          'Install FFmpeg, then try again.',
      );
    }
    const outDir = path.join(app.getPath('userData'), 'exports');
    fs.mkdirSync(outDir, { recursive: true });
    const base = sanitizeExportBase(path.basename(inputPath));
    // Unique name: never silently overwrite an earlier export, and
    // concurrent extracts of the same segment cannot race one file.
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const outputPath = path.join(
      outDir,
      `${base}-${req.startSec}s-${req.endSec}s-${stamp}.mp4`,
    );
    const timeoutMs = Math.min(
      30 * 60_000,
      Math.max(120_000, (check.lengthSec ?? 30) * 3_000),
    );
    const selectedEncoder = status.selected;
    const run = (encoder: NonNullable<typeof status.selected>) =>
      execFileP(
        ffmpegBin('ffmpeg'),
        [
          '-y', '-ss', String(req.startSec), '-to', String(req.endSec), '-i', inputPath,
          '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920',
          ...encoderArgs(encoder),
          '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outputPath,
        ],
        timeoutMs,
      );
    const finish = (
      encoderUsed: NonNullable<typeof status.selected>, hardware: boolean,
    ) => {
      const canonicalOut = fs.realpathSync(outputPath);
      allowlist.add(canonicalOut);
      return { outputPath: canonicalOut, encoderUsed, hardware };
    };
    try {
      await run(selectedEncoder);
      return finish(selectedEncoder, status.hardware);
    } catch (err) {
      // The cached encoder picture just proved stale: drop it so
      // the next status check re-probes FFmpeg.
      encoderCache = null;
      if (!status.hardware || !status.available.includes('libx264')) {
        throw plainFfmpegError(err, 'export that segment');
      }
      // GPU encoder listed but driver/GPU failed: fall back to CPU.
      console.warn(
        `[desktop] hardware encode failed (${screenedErrorDetail(err)}), falling back to libx264`,
      );
      try {
        await run('libx264');
      } catch (fallbackErr) {
        encoderCache = null;
        throw plainFfmpegError(fallbackErr, 'export that segment');
      }
      return finish('libx264', false);
    }
  }

  ipcMain.handle('proofcut:revealInFolder', async (event, filePath: string) => {
    assertTrustedSender(event);
    shell.showItemInFolder(canonicalAllowedFile(filePath));
  });

  ipcMain.handle('proofcut:encoderStatus', async (event) => {
    assertTrustedSender(event);
    return getEncoderStatus();
  });
  ipcMain.handle('proofcut:updateStatus', async (event) => {
    assertTrustedSender(event);
    return updateState;
  });
  ipcMain.handle('proofcut:checkForUpdates', async (event) => {
    assertTrustedSender(event);
    // Manual click checks even inside the 4-hour interval, but
    // IPC spam is rate limited: inside the window the current
    // state is returned without hitting the update feed again.
    if (ipcRateLimited(
      lastUpdateCheckIpcAtMs, Date.now(), UPDATE_CHECK_IPC_MIN_INTERVAL_MS,
    )) {
      return updateState;
    }
    lastUpdateCheckIpcAtMs = Date.now();
    return checkForUpdates(true);
  });
  ipcMain.handle('proofcut:installUpdate', async (event) => {
    assertTrustedSender(event);
    if (!updateState.canRestartToUpdate) return false;
    killServer();
    autoUpdater.quitAndInstall(false, true);
    return true;
  });
  ipcMain.handle('proofcut:appInfo', async (event) => {
    assertTrustedSender(event);
    return {
      version: app.getVersion(),
      platform: process.platform,
      desktop: true as const,
    };
  });
}

function killServer(): void {
  const child = serverChild;
  serverChild = null;
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32' && !app.isPackaged && child.pid) {
    // Dev spawns npx.cmd -> tsx; kill the tree or the grandchild
    // keeps the port. Packaged mode is a direct child: kill() is fine.
    execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], () => undefined);
  } else {
    child.kill();
  }
}

let createWindowInFlight: Promise<void> | null = null;

/**
 * Concurrent calls (ready + activate + second-instance) share one
 * in-flight creation instead of both passing the mainWindow null
 * check and spawning two servers/windows.
 */
function createWindow(): Promise<void> {
  if (createWindowInFlight) return createWindowInFlight;
  createWindowInFlight = createWindowOnce().finally(() => {
    createWindowInFlight = null;
  });
  return createWindowInFlight;
}

async function createWindowOnce(): Promise<void> {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    return;
  }
  if (!serverChild || serverChild.exitCode !== null) {
    serverChild = startServer();
  }
  await waitForServer(serverChild);
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    title: 'ProofCut',
    backgroundColor: '#F7F7F8',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  // The preload bridge follows this window, so the window must never
  // display anything but the loopback app. External web links open
  // in the OS browser; every other scheme is denied outright.
  const guardNavigation = (event: Electron.Event, url: string) => {
    const decision = navigationDecision(url, PORT);
    if (decision === 'allow') return;
    event.preventDefault();
    if (decision === 'external') void shell.openExternal(url);
  };
  win.webContents.on('will-navigate', guardNavigation);
  win.webContents.on('will-redirect', guardNavigation);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (navigationDecision(url, PORT) === 'external') void shell.openExternal(url);
    return { action: 'deny' };
  });
  if (shouldBlockDevTools(app.isPackaged)) {
    win.webContents.on('devtools-opened', () => win.webContents.closeDevTools());
  }
  mainWindow = win;
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });
  // Hand the token to the renderer as an HttpOnly, SameSite=Strict
  // cookie: every same-origin fetch carries it automatically (no UI
  // plumbing, no token in JS), cross-site pages never see it sent.
  await session.defaultSession.cookies.set({
    url: `http://127.0.0.1:${PORT}`,
    name: DESKTOP_TOKEN_COOKIE,
    value: DESKTOP_TOKEN,
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
  });
  await win.loadURL(`http://127.0.0.1:${PORT}/`);
  win.webContents.send('proofcut:updateState', updateState);
}

// One ProofCut at a time: a second launch would fight over the fixed
// loopback port, the allowlist, and the updater.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    // The app needs no camera/mic/location/notification permissions.
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) =>
      callback(false),
    );
    session.defaultSession.setPermissionCheckHandler(() => false);
    registerIpc();
    initAutoUpdate();
    try {
      await createWindow();
    } catch (err) {
      console.error(`[desktop] startup failed (${screenedErrorDetail(err)})`);
      dialog.showErrorBox(
        'ProofCut could not start',
        err instanceof Error ? err.message : 'The local ProofCut server did not start.',
      );
      killServer();
      app.quit();
      return;
    }
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        void createWindow().catch((err) =>
          console.error(`[desktop] reopen failed (${screenedErrorDetail(err)})`));
      }
    });
  });

  app.on('before-quit', killServer);

  app.on('window-all-closed', () => {
    killServer();
    if (process.platform !== 'darwin') app.quit();
  });
}
