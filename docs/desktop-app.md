# ProofCut desktop app (Electron prototype)

Prototype status: shell + local-file flow + GPU-encoder detection are
implemented and unit-tested. Installers are configured but a signed,
shippable Windows build still needs the steps at the bottom.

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
native dialog (`desktop/allowlist.ts`, entries expire after 8 hours).
Arbitrary paths from web content are rejected in the main process.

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
- Auto-update (electron-updater) is not wired yet.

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
- Timeline editing, auto-update, Tauri shell if installer size matters.
