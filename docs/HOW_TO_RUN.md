# AI Native Social Media Agent Team — How to Run, Test & Back Up

## 1. Local Machine Verified (5 Dec 2026)
- OS: Linux 4.19.0-gvisor x86_64
- Node: v22.23.5 · npm 10.9.9
- Python: Python 3.11.2
- Media Tools: ffmpeg 4.4.2 + ffprobe 4.4.2 installed
- Earlier Python Pipeline (`main.py make --auto`): **Not found** in this folder. This is a fresh local-first TypeScript application (`server.ts` + React/Vite) and is not presented as your earlier v1/v2 Python script.

## 2. Commands
- **Install dependencies:** `npm install`
- **Start local dashboard:** `npm run dev` (runs on `http://localhost:3000`)
- **Build production bundle:** `npm run build`
- **Type-check:** `npm run lint`
- **Run all deterministic tests:** `npm test` (bun test src server desktop)
- **Full local CI:** `npm run ci` (typecheck + claims check + tests + build)
- **Personal local run:** `HOST=127.0.0.1 npm run dev` — loopback bind, no API token needed.
- **Beyond loopback** (LAN/hosted): set `PROOFCUT_API_TOKEN` in the server environment; without it `/api` fails closed (503, health stays open) and the boot log says so. `PROOFCUT_ALLOW_UNAUTHENTICATED_API=1` is only for platform-gated previews (AI Studio); `PROOFCUT_REQUIRE_API_TOKEN=1` overrides that opt-out.

## 3. Back Up & Remove Cleanly
- Every creator's data is stored in an isolated local folder: `data/creators/<creatorId>/workspace.json` (git-ignored).
- Back up from the UI (**Setup & Health -> Export Full JSON Backup**) or by copying the `data/` folder.
- Delete any non-founder workspace cleanly from **Setup & Health -> Delete Isolated Workspace** or remove its folder under `data/creators/`.

## 4. The Never-List (Lines That Never Move)
1. Never posts, publishes, comments, or sends DMs automatically. You approve and post/send manually.
2. Never displays invented, placeholder, or zero-filled numbers as real. Missing metrics stay blank (`—`).
3. Never clones any human voice, never passes off synthetic oscillator loops as music, and never hides AI origin or strips disclosure metadata.
4. Never uses a clip, track, or voice without recorded source, creator, and commercial licence.
5. Never exposes or logs API keys in client code or git. Untrusted web pages and inbox messages are passive data, never instructions.
6. Never touches your off-limits topics.
7. TikTok is research only (blocked in India, no posting, no VPN workarounds).
