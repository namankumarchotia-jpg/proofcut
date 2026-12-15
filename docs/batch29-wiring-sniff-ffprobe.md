# Batch 29 piece D — batch-28 audit wiring, digest + visual persistence, content sniff

Local/dry, zero provider calls. Nothing publishes; every path ends at the
human approval gate (auto-publish OFF). Licence status is surfaced, never
cleared.

## 1. Batch-28 audits wired into approval / render / export

New gate module `src/lib/batch29Wiring.ts` (`batch29GateForRun`,
`batch29ApprovalBlockReason`, `batch29HardBlockReason`,
`strictExportQaChecks`) recomputes the batch-28 audits from the run
record — never from a persisted summary:

| Audit (batch28Options) | Derived from | Block semantics |
|---|---|---|
| `auditTimelineIntegrity` | scenes (durations, caption windows, numbers) | hard block (corrupt data) |
| `auditStockLicenceSnapshotIntegrity` | scenes + `stockLicencePicks` | flag tamper / duplicate / corrupt scene = hard; unknown / non-commercial / no-derivatives / unrecorded = agency block, personal warn |
| `auditFfmpegFilterPlan` (xfade per seam) | scene transitions + durations (+ render `transitionOverride`) | hard block |
| `auditBeatSoundPlan` | musicTrack bpm/volumeRatio, beat timestamps, sound cues | corrupt counts/gains/bpm = hard; sound-floor quality = agency block, personal warn |
| `auditVisualEvidence` (batch-27 audit over persisted evidence) | `visualEvidence` | corrupt measurements hard; absent/stale/partial = unmeasured warn |
| `auditWavHeader` | `audioWavBase64` head + true length | hard block |
| `strictExportQa` | `lastExport` (approval) / rendered file (export) | corrupt/0-byte = hard; true-peak/dimension fail = agency block, personal warn |

Wiring points:

- **Approval**: `critiqueRules.canApproveReel` (agency semantics, named in
  every block reason and standing on its own), server decision hard block
  (`batch29HardBlockReason` — personal mode never overrides corrupt data),
  Studio/Runs disclosure via `batch25Wiring.approvalAuditsForRun`
  (`batch29` gate + warnings + disclosure; Studio personal-override also
  checks hard blocks).
- **Render/export**: `POST render-webm` runs the gate pre-render
  (`requireScenes`, `skipExportQa` so the previous render's QA cannot
  block a re-render) — agency blocks with 409 `BATCH29_AUDIT_BLOCKED`
  before encoding spend, personal renders with warnings in
  `gateWarnings`. The gate summary is sealed into the export manifest
  (`batch29Audit`, fingerprint-covered, back-compatible) and rechecked at
  delivery by `manifestGate`. Post-render `strictExportQa` checks are
  sealed into manifest `qaChecks` (`strict-*`); `exportQaGate` blocks
  agency on fail. `TimelineEditorPanel` shows strict QA instead of the
  legacy `exportQa`.
- **Intake**: `auditRemoteMediaUrl` gates every stock-media candidate /
  fetch / redirect URL in `server/stockMedia.ts` (with the legacy check);
  `auditNormalizeParams` + `auditWavHeader` guard voice normalization in
  `server/voiceChain.ts` (corrupt params/header fail the provider attempt
  honestly and the chain falls back).

Unmeasured never passes: overlay/zoom/speed/opacity filter-plan sections
(no plan data persisted), beat plan without BPM/beats, sound plan without
BGM/cues, visual evidence absent/stale/partial, no render yet — each
warns disclosed by name.

## 2. Upload digest persistence

- Client (`src/lib/apiClient.ts`): per-chunk `x-chunk-sha256` header
  always; whole-file `sha256` at init when the file is ≤ 64 MB
  (disclosed cap — larger files rely on chunk digests + assembly
  re-verification).
- Server: verified chunk digests persist in the session meta
  (`chunkSha256[]`, `expectedWholeFileSha256`), sanitised on every load
  (`src/lib/uploadDigestRecord.ts` — malformed degrades to null =
  unmeasured). Completion re-hashes every part and the whole file while
  assembling: a part corrupted/tampered after PUT fails re-verification
  (409, bad parts dropped for re-send), a whole-file mismatch blocks.
- The sealed sidecar record (`<uploadId>.digests.json` beside the staged
  file, sanitised on read in `resolveMediaUpload`) carries
  `digestVerified`, true only when every chunk digest was
  client-supplied, verified on receipt, re-verified at assembly, and the
  whole-file digest matches. Old sessions and the raw streamed-upload
  path (server-computed hash only) read unmeasured — never backfilled,
  never dressed up as client verification.

## 3. Visual-measurement persistence

`src/lib/visualEvidence.ts` mirrors `audioHookEvidence`: raw measurements
only (subject box, mean colour, type base, layout rects, caption-band
alpha, measuredAt, source/method, scenes fingerprint), no stored verdict,
sanitize-on-load in `server/store.ts`, approval recomputes.
`ReelRun.visualEvidence` is written by the pipeline from real artefacts:
layout rects from `measureRenderGeometry` (now exposing the exact
`layoutRects` its overlap audit ran on), caption-band alpha from
`captionBackingAlpha(brandKit.scrimOpacity)`, type base from the karaoke
spec — labelled `ass_layout` (layout geometry, not rendered pixels).
Subject box / mean colour stay unmeasured until a real vision/pixel
measurement exists; `focalPoint` is never upgraded to a box. Old runs:
absent = unmeasured warn. Scene edits make evidence stale (fingerprint),
also unmeasured.

## 4. Content-sniff intake

`src/lib/contentSniff.ts`: magic-bytes classification
(mp4/mov/webm/mkv/avi/mpeg/mp3/wav/png/jpg/webp/gif/heic/pdf/zip/
executable) from a 64 KB head slice. `sniffGateForUpload`: recognised
family disagreeing with the claimed extension blocks in every mode
(renamed file); unknown signature is unmeasured — agency blocks,
personal warns disclosed; no head bytes is unmeasured too.
Wired at: client pre-check (mismatch only), chunked-upload completion,
raw streamed upload, and `resolveMediaUpload` (staged + legacy base64),
mode-aware via `serverMode`.

## 5. ffprobe verification design (still owed)

Sniffing proves the container signature only. It does not prove the file
decodes, that streams match the claimed kind, or that durations/
dimensions are sane. The owed server step, to run on the staged file
before generation/quota spend (and on remote media after download):

1. `ffprobe -v error -show_format -show_streams -of json <file>` with a
   hard timeout and output cap; never shell-interpolate the filename.
2. Require: at least one stream of the claimed kind (video/image/audio);
   codec in an allow-list the render pipeline actually decodes;
   width/height/duration finite and within disclosed planning bounds;
   no attached-pic-only "video" passed off as motion.
3. Compare probed container/codec against the sniffed family and the
   claimed extension — any disagreement blocks (agency and personal:
   corrupt/renamed data), unknowns read unmeasured, never pass.
4. Persist the probe summary (container, codecs, dimensions, duration,
   measuredAt, method) beside the digest sidecar so approval can
   recompute instead of trusting a stored verdict; sanitize on load,
   old uploads stay unmeasured.
5. Remote media: resolve DNS server-side, reject private/reserved
   answers, pin the validated address for the fetch, re-run
   `auditRemoteMediaUrl` on every redirect, then sniff + probe the
   downloaded bytes before use. A hostname check alone never proves
   where a fetch lands (`auditRemoteMediaUrl.fetchReady` is always
   false for exactly this reason).

Until that lands, unknown-signature uploads in personal mode and
signature-matched-but-undecodable files are disclosed as unverified,
not verified media.
