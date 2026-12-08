# Implementation — Video Sourcing (Round 17)

Date: 8 December 2026. Working directory: `~/workspace/proofcut-local-grind/video-sourcing/`
(copied from `video-learning/`; `r15-gemini/` and `video-learning/` untouched).

## What Naman asked for

ProofCut's reel pipeline only pulled images (Pixabay Photo, Openverse Image) and
Pixabay videos. Naman: the app "can't just only use images and all these, it
should also pull videos from youtubes, instagram, and meme templates and all
those." This build adds video clips from YouTube, Instagram (pasted URL), and
meme templates as reel source material.

## What was built

### New files

1. **`src/lib/videoSourcing.ts`** — pure helpers, no Node APIs (safe for the
   Vite client bundle and for bun tests):
   - YouTube Data API v3: `buildYouTubeSearchUrl`, `parseYouTubeSearchResponse`,
     `parseYouTubeDurations` (ISO 8601 → seconds), `searchYouTubeVideos`
     (fetch-injected; returns `[]` when no key, on network failure, or on API
     error — never throws). Durations are best-effort via a second
     `videos?part=contentDetails` call.
   - Instagram: `isInstagramUrl` / `extractInstagramShortcode` for
     instagram.com reel/post/reels/tv URLs.
   - yt-dlp: `buildYtDlpArgs` — format prefers the smallest mp4 rendition
     that is still 720p or better (`bv*[height=720][ext=mp4]` first, then any
     ≥720p mp4, then any mp4), `--max-filesize 25M` enforces the same 25 MB
     cap as stock media, `--no-playlist`, URL last, no shell ever involved.
   - Imgflip: `parseImgflipMemesResponse`, `fetchImgflipMemes` (free
     `https://api.imgflip.com/get_memes`, no key), `findImgflipTemplateForMeme`
     (entry NAME tried before aliases — an alias like "aura farming meme"
     must not steal the match from the Anupama/Avengers template),
     `rankImgflipTemplatesForQuery`.
   - Giphy: `parseGiphySearchResponse`, `searchGiphyMemes` — returns `[]`
     silently when no `GIPHY_API_KEY` is set. Giphy GIFs are served as mp4,
     so candidates are video.
   - Licence: `videoSourceLicence` wraps the existing `normalizeLicenceLabel`
     — anything without a stated licence is "licence unknown", never a block.

2. **`server/videoSourcing.ts`** — Node-side orchestration:
   - `searchYouTubeVideos(query)` — key via `resolveYouTubeApiKey()` (same
     resolution as the provider probe); `[]` when absent. Maps results to
     `StockCandidate` with provider `'YouTube Video'`.
   - `searchMemeTemplates(query, memeEntry?)` — Imgflip list cached 24h
     in-memory; a Knowledge Book meme match is preferred first, then
     query-ranked templates (up to 5), then Giphy (up to 3, key-gated).
     Providers `'Imgflip Meme'` (image) / `'Giphy Meme'` (video).
   - `downloadVideoWithYtDlp(url, outputPath, { runner })` — execFile, no
     shell, 90s timeout. Never throws for a missing binary or failed
     download; returns a discriminated result:
     `ytdlp_missing` / `download_failed` / `too_large` / `timeout`. The
     `runner` parameter exists so tests can simulate a missing binary.
   - `downloadYouTubeCandidateAsAsset` / `downloadInstagramUrlAsAsset` —
     yt-dlp download → `verifyAssetOnDisk` → `AssetProvenance` mirroring
     `downloadAndCacheStockAsset` (kind `stock_fallback`, origin
     `licensed_stock`, licence "licence unknown", `commercialAllowed: true`).
     Throws on failure with a `code` field; the scene caller catches and
     falls through, exactly like Pixabay/Openverse failures.

3. **`src/lib/videoSourcing.test.ts`** — 22 tests (node:test + assert, the
   project's existing pattern), all mocked, no real network or download:
   YouTube URL building, parse + skip malformed items, no-key → `[]`
   without calling fetch, network failure → `[]`, durations attached,
   ISO 8601 durations; Instagram URL/shortcode validation; yt-dlp args
   (720p mp4, 25M cap, URL last); yt-dlp missing-binary → `ytdlp_missing`,
   killed → `timeout`, max-filesize refusal → `too_large`; Imgflip parse +
   malformed → `[]`; KB meme name/alias matching (Anupama + Movie Quote
   cases); query ranking; Giphy parse + no-key silent skip; licence
   fallback ("licence unknown") and real-label passthrough.

### Modified files

4. **`server/stockMedia.ts`** —
   - `StockCandidate.provider` extended with `'YouTube Video' | 'Imgflip Meme'
     | 'Giphy Meme' | 'Instagram Video'`.
   - `sourceRealVisualsForScenes` loads `./videoSourcing` once via dynamic
     import before the scene loop (avoids a static import cycle, since
     videoSourcing imports StockCandidate/verifyAssetOnDisk from stockMedia).
   - Per scene query, after Pixabay Video/Photo + Openverse Image, it now
     also collects YouTube videos (up to 3) and meme templates (up to 3), in
     that order. Instagram is NOT part of automatic per-scene search.
   - Download loop branches on provider: `'YouTube Video'` downloads via
     yt-dlp (`downloadYouTubeCandidateAsAsset`); every other provider uses
     the existing `downloadAndCacheStockAsset` fetch path (Imgflip/Giphy
     URLs are direct files, so they work there unchanged). Ranking
     (`rankCandidatesByTagOverlap`), dedupe, verification, and the text-card
     fallback ladder are all untouched.

5. **`server.ts`** — new endpoint `POST /api/creators/:id/video-sourcing/instagram`:
   400 on missing/invalid URL, 404 on unknown workspace, 502 with a `code`
   (`ytdlp_missing` / `too_large` / `timeout` / `download_failed`) on
   download failure, 200 with the verified `asset` on success. The asset is
   saved into the workspace materials so it can be used as a scene visual.

## Verification (all run in the working directory)

- `bun test` — **197 pass, 0 fail, 29 files** (175 baseline + 22 new).
- `npx tsc --noEmit` — **clean, no errors**.
- `npx vite build` — **passes** (only the pre-existing chunk-size warning).

One real bug was caught by the tests during the build: the meme matcher
tried aliases longest-first, so the Anupama entry's "aura farming meme"
alias matched the "Aura Farming" template before "anupama avengers" was
tried. Fixed by trying the entry NAME first, then aliases in order.

## What still needs a live run (NOT done here — no live calls were made)

- A real YouTube search + yt-dlp download inside a reel generation
  (needs `YOUTUBE_API_KEY` set in the server env and yt-dlp present).
- A real Instagram pasted-URL download through the new endpoint (Instagram
  often requires login/cookies for yt-dlp; expect some URLs to fail and
  fall through — that path is built, not proven).
- A real Imgflip fetch (free, no key) and a real Giphy search (needs
  `GIPHY_API_KEY`).
- The AI Studio app sync after this lands in `main` (not pushed here).

## Honest limits

- **No Instagram search API exists**, and the app's Instagram token is
  invalid. Instagram is pasted-URL only, by design. Do not present it as
  searchable.
- **yt-dlp may not exist in the AI Studio server environment.** If it is
  missing, YouTube downloads return `ytdlp_missing` and the scene falls
  through to the next rung (or a text card) instead of failing the reel.
  On this machine yt-dlp 2026.12.06 is installed, but that proves nothing
  about the AI Studio server.
- **Giphy needs a key.** Without `GIPHY_API_KEY`, Giphy is skipped
  silently and only Imgflip memes are offered.
- **Licences are "licence unknown"** for YouTube, Instagram, and meme
  assets unless the source states one. Nothing is blocked on licence
  grounds, per Naman's 7 Dec 2026 ruling — the owner decides.
- **YouTube videos are full videos, not clips.** The pipeline downloads
  the whole video (under 25 MB) and uses it as the scene visual; trimming
  to the scene's seconds is a follow-up, not part of this build.
- Imgflip templates are **images**, not video. Motion memes come only
  from Giphy (key-gated).
