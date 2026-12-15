# Batch 31 lane C — ffprobe wiring + DNS pinned fetch + render-plan consumption

Local only. No push/PR/merge/publish. Zero quota in tests (injected
ffprobe runners, DNS resolvers, pinned connectors). Approval gate on
(auto-publish OFF); licence surfaced, never cleared; fail-closed.

Owned/edited: `server/ffprobeVerify.ts` (sanitize hardening),
`server/dnsPin.ts` (pinned transport), `src/lib/batch30RenderPlan.ts`
(unchanged — consumed), `server/serverRender.ts`, `server/stockMedia.ts`,
`server.ts` (upload paths, identified as the upload server file),
new `server/batch31ProbeWiring.ts`, `server/batch31RenderPlanConsume.ts`
(+ 3 test files), this doc. No lane-A modules, no
modesPipeline/geminiPipeline/types/store/night/trend, no
IMPLEMENTATION_RAPID_LIST.md edits.

## 1. ffprobe wiring (`server/batch31ProbeWiring.ts`)

- Gate rule everywhere: `blocked` = 409 in both modes;
  `unmeasured` (missing ffprobe / timeout / garbage) = agency 409,
  personal allowed with the warning named. Unmeasured is never a pass.
- Chunked-upload completion (`POST .../media-upload/:id/complete`) and
  raw streamed upload (`POST .../media-upload`) now probe the assembled
  file after the batch-29 sniff gate and digest re-verification,
  before staging is quoted as usable. Refusal deletes the staged bytes
  (+ digest/probe sidecars); chunked completion keeps the session so
  parts can be replaced / completion retried. Responses carry
  `probeVerdict` + `probeDisclosure`.
- Persistence without lane-B files: `ProbeSummary` sidecar
  `<uploadId>.probe.json` beside `<uploadId>.digests.json`, binding
  upload id, declared kind, sniffed family, byte size and whole-file
  SHA-256. No verdict is trusted from storage:
  `sanitizeProbeSummary` now re-derives hasMotionVideo/hasAudio/
  hasImage from the stream list and rejects implausible
  dimensions/duration/fps; a tampered summary poisons the sidecar
  record to null = unmeasured.
- `resolveMediaUpload` recomputes the gate from the sidecar
  (kind/size/digest binding; stale = unmeasured, never backfilled;
  old uploads without a sidecar read unmeasured). Legacy base64 has
  no staged file/sidecar: agency 409 (use staged upload), personal
  warns disclosed.
- Approval/render surface: `probeApprovalSurface` aggregates
  recompute over a run's assets (empty list = unmeasured, not
  verified); `preRenderGateBatch31` in serverRender aggregates it
  with the render-plan gate. Wiring that surface into the approval
  route/manifest is the owning lane's step (types/store untouched).
- Stock downloads probe after sniff/on-disk verification; blocked
  deletes + throws, unmeasured follows mode (default agency;
  `sourceRealVisualsForScenes` passes its mode). Sidecar
  `<assetId>.probe.json` beside the media file joins the licence
  record for recompute. Injected-transport exception, disclosed:
  `fetchImpl` test doubles without an injected `probeRunner` skip the
  probe, write NO sidecar, and read unmeasured at approval — fake
  fixture bytes cannot probe, and no verdict is faked. Production
  (pinned transport) always probes.

## 2. DNS pinned fetch (`server/dnsPin.ts` `fetchPinnedHttps`)

- Executes the batch-30 plan: audit URL text, resolve via injected
  resolver (default `dns.resolve4/6` with TTL), validate EVERY answer
  (mixed public+private fails closed before connect), connect only to
  the pinned address, `Host` + TLS SNI/certificate validation against
  the hostname, no re-resolution at connect time.
- Default connector: `https.request` to the pinned IP with a lookup
  that can only return the pin, `servername` = hostname,
  `rejectUnauthorized: true`, body size cap, timeout. IP-literal
  hosts send no SNI and validate the certificate against the literal.
- `fetchReady: true` only on attestation: the transport must report
  `connectedAddress` = pinned address and `tlsServernameUsed` =
  hostname (default connector proves it from `socket.remoteAddress`).
  A connector that re-resolves or stays silent gets its body refused
  and `fetchReady` stays false. The batch-30 plan object still
  returns `fetchReady: false` — a plan alone is not a fetch.
- Redirects: manual, each hop re-audited + re-resolved + re-pinned;
  https downgrade, loops and >5 redirects block. Pin expiry at
  connect time re-plans once instead of connecting stale; a second
  expiry blocks.
- Wired into `downloadAndCacheStockAsset`: pinned transport by
  default (25 MB cap, sourcing-budget timeout, circuit-breaker trip
  on timeout). Injected `fetchImpl` is disclosed as unpinned.
  Provider *search* API calls (fixed Pixabay/Openverse/Pexels hosts)
  still use global fetch — the arbitrary candidate-URL download was
  the SSRF surface; pinning search is a disclosed remainder.

## 3. Render-plan dry consumption (`server/batch31RenderPlanConsume.ts`)

- `consumeRenderPlanDry({input, plan, mode})`: input supplied →
  `buildRenderPlan` recomputes from scratch and a passed plan is
  cross-checked fragment-by-fragment (mismatch = tampered/stale,
  409). Passed plan alone → structural validation (version, verdict
  consistency, fragment presence + shell-metacharacter/bracket
  syntax); agency refuses it, personal consumes with an
  unrecomputed warning. Neither → unmeasured (agency 409, personal
  warns).
- Manifest seal shape: `RenderPlanManifestSeal` — plan version,
  verdict, source, mode, per-step fragment SHA-256, licence
  disclosures verbatim, canonical-payload `planFingerprint`,
  `encoderConsumed: false`. Sealing it into the export manifest
  (`server/exportManifest.ts`, not owned here) is the owning step.
- `serverRender.renderRunToServerMp4` accepts
  `renderPlanInput`/`renderPlan`/`renderPlanMode`, runs the gate
  before encoding (blocked/agency-unrecomputed throws 409-shaped,
  nothing encoded), returns `batch31RenderPlan`, and discloses the
  seal — or plan-unmeasured when absent — in QA notes. Dry means
  fragments are validated/gated/sealed, NOT spliced into the
  filtergraph; the splice needs render-verified work and is not
  claimed here.

## Incident note — stockMedia.ts restoration

A scripted splice in this lane matched the first `let resp` in
`server/stockMedia.ts` (inside `searchPixabayVideos`) instead of the
download function and deleted ~450 lines (search remainder,
Pixabay/Openverse/Pexels search, provider status, ext/mime inference,
download head). Restored the same session from the tsx compile cache
of the pre-edit file (`/tmp/tsx-0/...`, compiled JS) reconstructed to
typed TS; all exports back, `tsc --noEmit` clean, neighbouring stock
suites pass except the global-fetch-stub tests below. Original
comments in the restored region were lost; behaviour is from the
compiled cache. Parent should diff-review that region.

## Verification

- New: `bun test server/batch31ProbeWiring.test.ts
  server/batch31DnsPinnedFetch.test.ts
  server/batch31RenderPlanConsume.test.ts` — 18 pass, 0 fail.
- Neighbours: ffprobeVerify + dnsPin + batch30RenderPlan (28 pass),
  batch12a + batch14e + batch10b + serverRender pass; batch9b passes
  alone (flake under parallel load).
- Known breakage from pinning, by design: 4 tests stub
  `globalThis.fetch` and expect stock downloads to use it
  (batch7 premise, stockVision vision-wiring, batch11b x2). Pinned
  transport bypasses global fetch, so they now attempt real DNS for
  `images.example.com`. Migration: pass the stub as `fetchImpl` to
  `sourceRealVisualsForScenes` (already supported; search + download
  both honour it), or inject `pinnedResolver`/`pinnedConnector`/
  `probeRunner` (new pass-through params). Those test files are
  outside this lane's ownership, so they were not edited here.
- `tsc --noEmit` clean at time of writing.

## What remains live-only / not done

- No live ffprobe/DNS/network in tests; default runner/resolver/
  connector paths are exercised only by construction + attestation
  checks. First live stock download + upload should be watched.
- Desktop bundle still needs ffprobe shipped beside ffmpeg; until
  then agency intake on a ffprobe-less install blocks disclosed.
- Approval-route + export-manifest sealing of probe/render seals
  (lane B types/store + exportManifest owners).
- Encoder splice of overlay/zoom/speed fragments (render-verified
  step; seal says `encoderConsumed: false` until then).
- Provider search API fetch pinning; remote-media paths outside
  stockMedia (bgmSourcing, videoSourcing downloads) not pinned here.
- Full-decode verification (`ffmpeg -f null`) still specced, not built.
