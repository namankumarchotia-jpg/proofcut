/**
 * ProofCut desktop (Electron) main process — prototype.
 *
 * Starts the existing Express server as a child process on a loopback
 * port, opens it in a BrowserWindow with secure defaults, and exposes
 * a narrow preload bridge for native local-file work:
 *   openVideoFile / probeLocalFile / extractSegment / revealInFolder
 *   / encoderStatus / appInfo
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
      console.warn('[desktop] could not link dist into userData', err);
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
          res.on('data', (c: Buffer) => chunks.push(c));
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
  console.error(`[desktop] ${action} failed`, err);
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
  if (encoderCache) return encoderCache;
  try {
    const { stdout, stderr } = await execFileP(
      ffmpegBin('ffmpeg'),
      ['-hide_banner', '-encoders'],
      15_000,
    );
    const status = selectEncoder(process.platform, parseFfmpegEncoders(stdout + stderr));
    // Cache only a working result: if FFmpeg is installed later in
    // the session, the next check must see it without a restart.
    if (status.available.length) encoderCache = status;
    return status;
  } catch {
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
  const data = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: { codec_type?: string; codec_name?: string; width?: number; height?: number }[];
  };
  const video = data.streams?.find((s) => s.codec_type === 'video');
  return {
    path: filePath,
    durationSec: data.format?.duration ? Number(data.format.duration) : null,
    width: video?.width ?? null,
    height: video?.height ?? null,
    videoCodec: video?.codec_name ?? null,
    hasAudio: Boolean(data.streams?.some((s) => s.codec_type === 'audio')),
  };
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
 * download in the background, install on quit or via the renderer's
 * "Restart to update" button. Feed is GitHub Releases of the public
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
  autoUpdater.autoInstallOnAppQuit = true;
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

/** IPC is only for our own loopback page, never a stray frame. */
function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url ?? '';
  if (!isTrustedAppUrl(url, PORT)) {
    throw new Error('That request did not come from the ProofCut app window.');
  }
}

function registerIpc(): void {
  ipcMain.handle('proofcut:openVideoFile', async (event) => {
    assertTrustedSender(event);
    const result = await dialog.showOpenDialog({
      title: 'Open a local video',
      properties: ['openFile'],
      filters: [
        { name: 'Video', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', '3gp', 'mpg', 'mpeg'] },
        { name: 'Image', extensions: ['png', 'jpg', 'jpeg', 'webp', 'heic', 'heif'] },
        { name: 'All files', extensions: ['*'] },
      ],
    });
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
      if (!req || typeof req !== 'object') {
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
      if (!status.available.length) {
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
      const run = (encoder: typeof status.selected) =>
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
      const finish = (encoderUsed: typeof status.selected, hardware: boolean) => {
        const canonicalOut = fs.realpathSync(outputPath);
        allowlist.add(canonicalOut);
        return { outputPath: canonicalOut, encoderUsed, hardware };
      };
      try {
        await run(status.selected);
        return finish(status.selected, status.hardware);
      } catch (err) {
        if (!status.hardware || !status.available.includes('libx264')) {
          throw plainFfmpegError(err, 'export that segment');
        }
        // GPU encoder listed but driver/GPU failed: fall back to CPU.
        console.warn('[desktop] hardware encode failed, falling back to libx264', err);
        try {
          await run('libx264');
        } catch (fallbackErr) {
          throw plainFfmpegError(fallbackErr, 'export that segment');
        }
        return finish('libx264', false);
      }
    },
  );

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
    // Manual click: always check, even inside the 4-hour interval.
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

async function createWindow(): Promise<void> {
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
      console.error('[desktop] startup failed', err);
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
        void createWindow().catch((err) => console.error('[desktop] reopen failed', err));
      }
    });
  });

  app.on('before-quit', killServer);

  app.on('window-all-closed', () => {
    killServer();
    if (process.platform !== 'darwin') app.quit();
  });
}
