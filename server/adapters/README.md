# Phase 4 adapters

Optional external adapters from the Phase 4 plan
(`top-free-additions-antigravity-proofcut-plan.md`). Every adapter is
behind an env feature flag, OFF by default, adds no dependency to
`package.json`, and reports an honest `disabled` / `missing` /
`available` status instead of failing. Nothing here publishes
anything; auto-publish stays off and the human approval gate is
unchanged.

| Unit | File | Flag (set `=1` to enable) | External need |
|---|---|---|---|
| (a) FFmpeg export preset + QA gate | `ffmpegQa.ts` | `PROOFCUT_ADAPTER_FFMPEG_QA` | `ffmpeg` + `ffprobe` on PATH |
| (b) PySceneDetect / Auto-Editor preprocessing | `preprocess.ts` | `PROOFCUT_ADAPTER_PREPROCESS` | `scenedetect` / `auto-editor` on PATH, or `PROOFCUT_SCENEDETECT_BIN` / `PROOFCUT_AUTO_EDITOR_BIN` |
| (c) Word-level captions | `captions.ts` | `PROOFCUT_ADAPTER_CAPTIONS` | faster-whisper runner injected by host, or `SARVAM_API_KEY` via secure entry |
| (d) Licence register gate | `licenceGate.ts` | `PROOFCUT_ADAPTER_LICENCE_GATE` | `licence-register.csv` text supplied by caller |
| (e) Per-render experiment logging | `renderLog.ts` | `PROOFCUT_ADAPTER_RENDER_LOG` | experiment-log file path supplied by caller |

Shared: `adapterFlags.ts` (flag parsing + status type), `csv.ts`
(minimal CSV parse/format), `index.ts` (barrel export).

Design rules, per plan:

- Command builders return argument arrays for `execFile` (no shell).
  Parsers are pure. Unit tests need no binaries; the one ffmpeg
  integration test skips cleanly when ffmpeg/ffprobe are absent.
- Missing tool or key = feature skips and says why. A QA pass, a
  licence `allow`, or a caption result is information for the human
  gate, never a publish decision.
- No secret lives in this folder. The Sarvam key is read from the
  caller's env at send time and never echoed. Verified live
  31 Dec 2026: model `saaras:v3`, fields model/language_code/
  mode=transcribe/with_timestamps=true; timestamps are
  segment-level (whole phrases), not per-word — true word timing
  needs the faster-whisper rung. PySceneDetect 0.7.4 / Auto-Editor
  31.14.0 CLI flags verified live 31 Dec 2026 (exact PC venv
  versions); the 0.7.4 CSV Timecode List preamble is handled.
- Licence rule: no row and no proof = do not publish. EXAMPLE
  register rows never clear a real asset.

Landed as small flag-gated PRs after main CI went green and Naman
approved deployment (31 Dec 2026). Real-material check that day:
existing 17.4s reel failed QA on 25 fps, export preset fixed it to
30 fps/1080x1920/AAC 48kHz/faststart with loudness -15.01 to
-13.99 LUFS; black/freeze/silence detectors verified on a defect
clip (freeze-to-EOF parser fix included).

## Wiring (31 Dec 2026)

`wiring.ts` connects the adapters to the render endpoint
(`POST /api/creators/:id/reels/:runId/render-webm`), still flag-off
by default; flag off = flow unchanged.

- Licence gate runs before encoding over referenced materials:
  agency blocks unknown/EXAMPLE/missing-proof, personal warns.
  Register path: `PROOFCUT_LICENCE_REGISTER` or
  `data/licence-register.csv`.
- FFmpeg QA runs on the rendered file; vertical preset also writes
  a `.preset.mp4` re-encode (loudnorm -14 LUFS two-pass) and a
  `.contact.jpg` sheet. Agency blocks on QA fail, personal warns.
  Response carries `adapterQa`, `licenceGate`, `renderLog` and
  `adapterStatuses` (disabled/missing/available per adapter).
- Render log appends one experiment row per render:
  `PROOFCUT_EXPERIMENT_LOG` or `data/experiment-log.csv`.
- faster-whisper runner resolves from
  `PROOFCUT_FASTER_WHISPER_PYTHON` or `PROOFCUT_VIDEO_TOOLS_VENV`
  (PC: `C:\Users\naman\video-tools-venv`); absent = clean skip.
  Model via `PROOFCUT_FASTER_WHISPER_MODEL` (default small),
  compute_type float32 (int8 unsupported on ARM64). Sarvam rung
  stays segment-level; word timing is faster-whisper's job.

Wiring verified locally 31 Dec 2026: full suite 6643 pass / 0 fail, build ok.
