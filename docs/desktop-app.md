# ProofCut desktop app (Electron prototype)

Status: shell + local-file flow + GPU-encoder detection + auto-update
are implemented and unit-tested. Windows ARM64 + x64 NSIS installers
are configured (free, unsigned test build — see signing note).

## Why desktop
- Local files in place: open a multi-GB client video from disk — no upload,
  no chunking, no browser/container limits. The file never leaves the machine.
- GPU export: NVENC / Intel Quick Sync / Apple VideoToolbox when FFmpeg
  lists them, automatic libx264 (CPU) fallback if the GPU encode fails.
- Agency privacy: client footage stays local; only AI copy/critique calls
  (when provider keys are configured) leave the machine.

## Run in development
```bash
npm install          # installs electron + electron-builder devDeps
npm run desktop:dev  # builds desktop/dist/main.cjs + preload.cjs, launches Electron
```
The main process starts the existing Express server (`tsx server.ts`) on
loopback port 47831 (`PROOFCUT_DESKTOP=1`) and loads it in a BrowserWindow
with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.

In the app: **Your videos & drafts → Turn my video into a reel →
“Desktop: open a local video”** (only visible in the desktop shell; the
web app is unchanged). Pick a file in the native dialog, see its probed
duration/resolution/codec, choose start/end seconds, and extract a
1080×1920 vertical segment to the app exports folder. The encoder used
(GPU/CPU) is reported; nothing is uploaded or posted.

Security: the renderer can only probe/extract/reveal files chosen in the
native dialog (`desktop/allowlist.ts`, entries expire after 8 hours,
relative paths rejected, symlinks resolved before the check so a swapped
link does not inherit a pick's permission). The window may only display
the loopback app origin — navigation elsewhere is blocked, web links open
in the OS browser, other URL schemes are denied, and every IPC handler
verifies the sender frame is the loopback origin (`desktop/security.ts`),
because the preload bridge follows the window. Camera/mic/location
permissions are denied; one instance runs at a time; signing/publishing
env secrets (GH_TOKEN, CSC_*, APPLE_*) are stripped from the server child.
Segments are capped at 10 minutes and exports get unique names (never a
silent overwrite). If FFmpeg is missing or has no H.264 encoder the app
says so plainly instead of claiming a libx264 fallback, and re-checks on
the next use so installing FFmpeg needs no restart.

## Build installers
```bash
npm run desktop:pack   # unpacked app in release/ (quick check)
npm run desktop:dist   # installers: Windows NSIS, macOS dmg, Linux AppImage
```
Config lives in `package.json` → `build` (appId `com.proofcut.app`,
productName `ProofCut`). Packaged mode runs the esbuild-bundled server
(`desktop/dist/server.cjs`, `NODE_ENV=production`, serves `dist/`) with
Electron's Node (`ELECTRON_RUN_AS_NODE=1`).

### FFmpeg bundling (required before shipping)
Dev uses `ffmpeg`/`ffprobe` from PATH. Packaged builds expect them in
`resources/ffmpeg/` (copied via `extraResources` to `resources/ffmpeg`
in the app, resolved in `desktop/main.ts`). Ship an **LGPL** FFmpeg build
(no `--enable-gpl` components such as libx264 in that binary — note this
means the CPU fallback encoder in a bundled LGPL build must be the native
`mpeg4`/openh264-style alternative, or license x264 commercially; decide
before release). This licensing choice is the main packaging decision.

### Signing / notarisation (required before shipping)
- Windows: Authenticode code-signing certificate (OV/EV) for the NSIS
  installer, otherwise SmartScreen warnings.
- macOS: Apple Developer ID signing + notarisation, hardened runtime.
- Auto-update IS wired (below). A paid certificate is optional and
  only removes the SmartScreen warning; it is not required for updates.

## What works offline vs needs keys
Offline/local: open/probe/extract local files, reframe, scene detection,
loudnorm, burned captions/credit, approval gates, agency library records.
Needs provider keys (same AI Studio Secrets names, set in the desktop
environment): AI hook/caption copy, critique, Learn-from-Video analysis,
stock search, YouTube/Instagram OAuth connection.

## Roadmap (not in this prototype)
- Local Whisper transcription (word timings → real captions, pause/filler
  cuts) and face tracking for reframe — the two biggest quality unlocks.
- Watch folders + batch queue, background rendering, notifications.
- Timeline editing, Tauri shell if installer size matters.


## Windows ARM64 + auto-update (free test build)

Builds (no payment, no certificate, nothing published):
```bash
npm run desktop:dist:win-arm64   # NSIS installer, Windows on ARM
npm run desktop:dist:win-x64     # NSIS installer, Intel/AMD Windows
```
Artifacts land in `release/` as `ProofCut-<version>-win-arm64-setup.exe`
plus `latest.yml` update metadata. Signing/editing the exe is disabled
(`signAndEditExecutable: false`, `forceCodeSigning: false`), but the NSIS
installer step itself still needs Wine when cross-building from Linux
(see "Building the NSIS installer" below) — build on Windows or via the
GitHub Actions workflow.

### How updates work (like mainstream apps)
- `electron-updater` checks GitHub Releases of the public repo
  `namankumarchotia-jpg/proofcut` on launch and every 4 hours
  (`package.json` → `build.publish`).
- A newer release downloads in the background; the sidebar banner
  shows progress, then **Restart to update** — or it installs
  automatically when the user quits (`autoInstallOnAppQuit`).
- Dev builds show "updates off in development build" and never crash.
  The same plain disabled state covers unsigned macOS (Squirrel.Mac
  refuses unsigned apps) and non-AppImage Linux; Windows NSIS and Linux
  AppImage builds update automatically. A manual **Check for updates**
  click always checks immediately, including retrying after an error.
- Integrity: the installer sha512 in `latest.yml` is verified before
  install. That works unsigned; a code-signing certificate (paid,
  optional, `CSC_LINK` + `CSC_KEY_PASSWORD` env) only removes the
  Windows SmartScreen "unknown publisher" warning, which is expected
  for this free test build: users click **More info → Run anyway**.

### Release flow (requires owner approval before first publish)
1. Bump `version` in `package.json` (currently 0.1.0). The version
   number is what the updater compares — no bump, no update.
2. `npm run desktop:release:win` builds ARM64 + x64 and publishes to
   GitHub Releases (needs a `GH_TOKEN` with repo release rights, set
   by the owner; never commit it). This uploads the installers and
   `latest.yml` — do not run it without explicit approval.
3. Installed apps see the new release, download, and prompt to restart.

### FFmpeg on Windows ARM64
No free LGPL Windows-ARM64 FFmpeg binary was bundled in the test
build. Drop `ffmpeg.exe` + `ffprobe.exe` (ARM64 build) into
`resources/ffmpeg/win32-arm64/` before building (x64:
`resources/ffmpeg/win32-x64/`; flat `resources/ffmpeg/` also works)
and they are packaged automatically. Without them the app falls back
to a system `ffmpeg` on PATH and says so in the log; local-file
probe/extract then needs FFmpeg installed. Do not bundle GPL/nonfree
FFmpeg builds in a shipped product without a licensing decision.

### Building the NSIS installer
NSIS cross-build from Linux needs Wine (not available in the dev
container; apt install hung on network). Verified here instead:
ARM64 unpacked app + `ProofCut-<version>-win-arm64.zip` test artifact
(PE machine 0xAA64 = ARM64). The free path to the real installer is
the GitHub Actions workflow `.github/workflows/desktop-release.yml`
(windows-latest runner, manual dispatch, publish input defaults to
false): it builds ARM64 + x64 NSIS installers and, only when the
owner sets publish=true, creates the GitHub Release that installed
apps auto-update from. Nothing is published by default.
Note: the workflow file could not be pushed by the Muse GitHub App
(403, no workflows permission). The owner adds
`.github/workflows/desktop-release.yml` once via the GitHub web UI
(content in the PR description / local tree), or grants the app
workflows permission. Until then, build installers on a Windows
machine with `npm run desktop:dist:win-arm64`.
