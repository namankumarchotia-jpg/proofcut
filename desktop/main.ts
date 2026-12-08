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
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DesktopPathAllowlist, validateSegment } from './allowlist';
import { encoderArgs, parseFfmpegEncoders, selectEncoder, type EncoderStatus } from './encoder';
import { autoUpdater } from 'electron-updater';
import {
  UPDATE_CHECK_INTERVAL_MS,
  initialUpdateState,
  reduceUpdate,
  shouldCheckForUpdate,
  updateDisabledReason,
  type UpdateEvent,
  type UpdateState,
} from './updater';

const PORT = Number(process.env.PROOFCUT_DESKTOP_PORT) || 47831;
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
    ...process.env,
    PORT: String(PORT),
    PROOFCUT_DESKTOP: '1',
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
      if (!fs.existsSync(distLink)) {
        fs.symlinkSync(distTarget, distLink, process.platform === 'win32' ? 'junction' : 'dir');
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

function waitForServer(timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(`http://127.0.0.1:${PORT}/`, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() > deadline) reject(new Error('ProofCut server did not start in time.'));
        else setTimeout(attempt, 400);
      });
    };
    attempt();
  });
}

function execFileP(file: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(Object.assign(err, { stdout, stderr }));
      else resolve({ stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

async function getEncoderStatus(): Promise<EncoderStatus> {
  if (encoderCache) return encoderCache;
  try {
    const { stdout, stderr } = await execFileP(ffmpegBin('ffmpeg'), ['-hide_banner', '-encoders']);
    encoderCache = selectEncoder(process.platform, parseFfmpegEncoders(stdout + stderr));
  } catch {
    encoderCache = selectEncoder(process.platform, new Set(['libx264']));
  }
  return encoderCache;
}

async function probeFile(filePath: string) {
  const { stdout } = await execFileP(ffmpegBin('ffprobe'), [
    '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height',
    '-of', 'json', filePath,
  ]);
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

async function checkForUpdates(): Promise<UpdateState> {
  const disabled = updateDisabledReason({ isPackaged: app.isPackaged, platform: process.platform });
  if (disabled) return setUpdateState({ type: 'disabled', reason: disabled });
  if (!shouldCheckForUpdate(updateState, Date.now())) return updateState;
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
  const disabled = updateDisabledReason({ isPackaged: app.isPackaged, platform: process.platform });
  if (disabled) {
    setUpdateState({ type: 'disabled', reason: disabled });
    return;
  }
  // Explicit feed as well as package.json publish config: some targets
  // (zip) don't embed app-update.yml, and the updater must still work.
  autoUpdater.setFeedURL({ provider: 'github', owner: 'namankumarchotia-jpg', repo: 'proofcut' });
  autoUpdater.autoDownload = true;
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

function registerIpc(): void {
  ipcMain.handle('proofcut:openVideoFile', async () => {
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
    const picked = result.filePaths[0];
    allowlist.add(picked);
    const stat = fs.statSync(picked);
    return { path: picked, name: path.basename(picked), sizeBytes: stat.size };
  });

  ipcMain.handle('proofcut:probeLocalFile', async (_e, filePath: string) => {
    allowlist.assertAllowed(filePath);
    return probeFile(filePath);
  });

  ipcMain.handle(
    'proofcut:extractSegment',
    async (_e, req: { path: string; startSec: number; endSec: number }) => {
      allowlist.assertAllowed(req.path);
      const probe = await probeFile(req.path);
      const check = validateSegment(req, probe.durationSec);
      if (!check.ok) throw new Error(check.error);
      const outDir = path.join(app.getPath('userData'), 'exports');
      fs.mkdirSync(outDir, { recursive: true });
      const base = path.basename(req.path).replace(/\.[^.]+$/, '');
      const outputPath = path.join(outDir, `${base}-${req.startSec}s-${req.endSec}s.mp4`);
      const status = await getEncoderStatus();
      const run = (encoder: typeof status.selected) =>
        execFileP(ffmpegBin('ffmpeg'), [
          '-y', '-ss', String(req.startSec), '-to', String(req.endSec), '-i', req.path,
          '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920',
          ...encoderArgs(encoder),
          '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outputPath,
        ]);
      try {
        await run(status.selected);
        allowlist.add(outputPath);
        return { outputPath, encoderUsed: status.selected, hardware: status.hardware };
      } catch (err) {
        if (!status.hardware) throw err;
        // GPU encoder listed but driver/GPU failed: fall back to CPU.
        console.warn('[desktop] hardware encode failed, falling back to libx264', err);
        await run('libx264');
        allowlist.add(outputPath);
        return { outputPath, encoderUsed: 'libx264', hardware: false };
      }
    },
  );

  ipcMain.handle('proofcut:revealInFolder', async (_e, filePath: string) => {
    allowlist.assertAllowed(filePath);
    shell.showItemInFolder(filePath);
  });

  ipcMain.handle('proofcut:encoderStatus', async () => getEncoderStatus());
  ipcMain.handle('proofcut:updateStatus', async () => updateState);
  ipcMain.handle('proofcut:checkForUpdates', async () => checkForUpdates());
  ipcMain.handle('proofcut:installUpdate', async () => {
    if (!updateState.canRestartToUpdate) return false;
    serverChild?.kill();
    autoUpdater.quitAndInstall(false, true);
    return true;
  });
  ipcMain.handle('proofcut:appInfo', async () => ({
    version: app.getVersion(),
    platform: process.platform,
    desktop: true as const,
  }));
}

async function createWindow(): Promise<void> {
  serverChild = startServer();
  await waitForServer();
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
  // Keep navigation inside the local app; external links go to the OS browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(`http://127.0.0.1:${PORT}`)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow = win;
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });
  await win.loadURL(`http://127.0.0.1:${PORT}/`);
  win.webContents.send('proofcut:updateState', updateState);
}

app.whenReady().then(async () => {
  registerIpc();
  initAutoUpdate();
  await createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on('window-all-closed', () => {
  serverChild?.kill();
  if (process.platform !== 'darwin') app.quit();
});
