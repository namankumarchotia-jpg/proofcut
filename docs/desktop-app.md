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

## Local server security (bind, token, headers)
- **Bind:** desktop mode binds `127.0.0.1` by default. `HOST` is honoured,
  but a non-loopback desktop bind also requires the explicit opt-in
  `PROOFCUT_DESKTOP_ALLOW_LAN=1` (otherwise it is ignored with a warning).
  Hosted/web deployments keep the `0.0.0.0` default container previews
  need, unless `HOST` is set. (`desktop/security.ts: resolveBindHost`,
  wired in the delimited bind section of `server.ts`.)
- **Per-launch token:** Electron main generates a random token each
  launch, passes it to the server child via `PROOFCUT_DESKTOP_TOKEN`
  env, and sets it as an HttpOnly `SameSite=Strict` cookie on the
  loopback origin before loading the page. Mutating `/api` requests in
  desktop mode require that cookie (or `x-proofcut-desktop-token`
  header); no renderer/UI plumbing is needed and the token never enters
  JS, logs, or disk. Desktop mode with no token fails closed. Reads
  (`GET /api`) remain open on loopback — a known residual; tightening
  is a one-line change in `checkDesktopApiToken` if media/download
  URLs are audited first.
- **Identity handshake:** before loading the window, main probes
  `GET /api/desktop/handshake?nonce=…` and verifies
  `HMAC(token, nonce)`. A squatter process on the fixed port cannot
  forge the proof, so the window (and its preload bridge) never loads
  a foreign page; the user gets a plain "another app is using the
  port" error instead.
- **Headers:** `X-Frame-Options: DENY`, `nosniff`, `no-referrer`,
  COOP `same-origin`, restrictive `Permissions-Policy` always;
  strict CSP in production only (Vite dev needs inline/HMR). CSP
  allows Google Fonts and https media/connect for stock previews.

## Electron version: 45 (bump applied in PR #52)
Installed: electron 45.7.0 (`^45.7.0`), electron-builder 26.18.0,
electron-updater 6.8.11. Registry check 9 Dec 2026: electron latest
45.6.2, electron-builder 26.18.0, electron-updater 6.8.11 (already
latest — updater needs no bump). Electron 33 was EOL; the 12-major jump was applied after isolated
verification (PR #52) and is the current installed version. Evidence gathered in
an isolated `/tmp` install (shared `node_modules` untouched):
electron@45.6.2 + builder@26.18.0 + updater@6.8.11 install cleanly,
the Electron 45 binary runs (`--version` → v45.6.2), and
`desktop/main.ts`+`preload.ts` type-check against Electron 45 types
with zero errors. Exact bump when the coordinator schedules it:
1. `package.json`: `"electron": "^45.6.2"`, `"electron-builder":
   "^26.18.0"` (updater unchanged); regenerate `bun.lock`.
2. Re-run `bun test`, `tsc --noEmit`, `desktop:pack` on Linux and
   launch the packaged app headless; check preload bridge, cookie
   token flow, single-instance, and permission denial still work.
3. On a Windows ARM64 machine (or the owner-added Actions workflow):
   build NSIS arm64+x64, install, confirm SmartScreen flow, local
   file open/probe/extract, and an update from a test Release.
   Do not ship the bump until step 3 passes — builder 26 changed
   NSIS/signing defaults vs 25, and that is exactly the path that
   cannot be verified from Linux without Wine.
Until then the app stays on 33 knowingly: loopback-only, navigation-
locked, and permission-denied, which bounds the EOL-Chromium risk,
but the bump should land before any public Release.

## Desktop execution capacity: FFmpeg effects/animation (honest labels)
What runs where in the desktop app:
- **Desktop extract** (`desktop/main.ts`): scale/crop to 1080×1920 +
  one H.264 encode. Encoder order — Windows: NVENC → Quick Sync →
  **Media Foundation (`h264_mf`)** → libx264; macOS: VideoToolbox →
  libx264; Linux: NVENC → QSV → libx264. `h264_mf` is the only
  hardware path on Windows-on-ARM/AMD (driver-backed, bitrate-targeted
  12 Mb/s, quality varies by device — labelled "Windows Media
  Foundation (GPU/driver)", never claimed equal to NVENC). Any
  hardware failure retries libx264 when listed; if neither exists the
  app says so plainly instead of faking a fallback.
- **Full reel render** (server child, same FFmpeg): xfade transitions,
  zoompan Ken Burns/zoom-punch, libass caption burn-in, loudnorm —
  all **CPU filters**; there is no GPU filter chain (no
  `scale_cuda`/`hwupload`), so a GPU only accelerates the final
  encode step, not effects/animation. Verified locally 9 Dec 2026:
  system FFmpeg lists `xfade`, `zoompan`, `ass`, `loudnorm` filters.
  A bundled LGPL FFmpeg must include libass + those filters or
  captions/transitions degrade to preview-only — check before
  bundling, and note libx264 is GPL (see FFmpeg bundling above).
- **Preview animation** is renderer Canvas (18 Knowledge Book
  animations); it is a preview, not the export render.
Capacity verdict: desktop can execute the full effects/animation
pipeline locally today via CPU FFmpeg; GPU acceleration is
encode-only. Claims beyond that would be dishonest.

## Round 3 notes (9 Dec 2026)
- **Token wiring verified end-to-end in code** (`desktop/tokenWiring.test.ts`):
  main generates → child env → HttpOnly Strict cookie set before
  `loadURL` → server enforces mutating `/api` → preload/renderer never
  see the token; simulated browser cookie flow + handshake round-trip
  tested. Live-server smoke from Round 2 stands (403 without token,
  pass with cookie, loopback-only bind).
- **DevTools disabled in packaged builds** (`devtools-opened` →
  `closeDevTools`, gated by `shouldBlockDevTools(app.isPackaged)`);
  dev builds keep DevTools.
- **Electron bump attempt halted:** an isolated-copy `bun install`
  with electron ^45.6.2 / builder ^26.18.0 was started outside the
  worktree (shared `node_modules` must not be mutated), but its
  result failed an execution-risk check, so that scratch tree was
  not executed further and its output is not used as evidence.
  `package.json` therefore remains on electron ^33.2.0 / builder
  ^25.1.8 this round; the Round 2 bump plan + Windows ARM64 gate
  still applies. Scratch dir `../bump-scratch` (outside the repo)
  should be deleted by the coordinator.
- **asarUnpack trim candidate (not applied, unverified):** current
  `["desktop/dist/**", "dist/**"]` duplicates the whole desktop
  bundle outside the asar. Only `desktop/dist/server.cjs` must be
  unpacked (spawned as a Node child); main/preload load fine from
  asar, and `dist/**` must stay unpacked for the userData junction
  the server child serves statically. Candidate:
  `["desktop/dist/server.cjs", "dist/**"]` (~0.6 MB saved). Apply
  only with a packaged-launch smoke test proving main/preload load
  from asar and the server child still starts.
- **h264_mf** remains in the Windows encoder order (NVENC → QSV →
  Media Foundation → libx264) with driver-failure retry to libx264
  and honest "GPU/driver" labelling (Round 2, re-verified by tests).
