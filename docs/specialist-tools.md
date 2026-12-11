# Specialist tools adoption plan

Free-only, lawful, sell-ready constraints. Researched 11 Dec 2026.
Licence notes are engineering summaries, not legal advice.

## Adopt now (this change)

- **Dependabot** (`.github/dependabot.yml`): `bun` + `github-actions`
  ecosystems, weekly, grouped minor/patch, majors ignored initially.
  Note: dependency-graph alerts may not read `bun.lock`; pair with
  `bun audit` in CI.
- **CodeQL** (`.github/workflows/security.yml`): free on public repos,
  JS/TS + Actions, default query suite.
- **gitleaks CLI** (MIT, pinned container, not the EULA Action):
  full-history secret scan, redacted SARIF. Report-only
  (`--exit-code 0`) for the first triage cycle; baseline known fixture
  false positives, then make it a required gate. Also enable GitHub
  secret scanning + push protection in repo Settings (free, public repo).

## Adopt next (ranked)

1. **FFmpeg analysis pack** — `scdet`, `silencedetect`, `blackdetect`,
   two-pass `loudnorm`, ASS captions via libass. Exclude GPL filters
   (`cropdetect`, `eq`, `hqdn3d`, `delogo`); never `--enable-nonfree`.
   Probe filters at startup; golden-clip precision/recall before claims.
2. **whisper.cpp sidecar** (MIT) for desktop transcription; small-q5_1
   default, optional turbo model download, checksum-pinned. Same
   transcript interface faster-whisper (MIT) can implement server-side.
3. **MediaPipe Tasks Vision** (Apache-2.0) face-aware 9:16 crop in
   renderer; self-host WASM/model, no recognition, no upload.
4. **Playwright + axe** visual QA smoke (Apache-2.0 / MPL-2.0):
   Linux-CI baselines, seeded data, no client media in artifacts,
   7-day artifact retention.
5. **Lawful import**: user upload first, Dropbox Chooser / Drive
   Picker second, authorised Meta professional accounts third.
   No arbitrary YouTube/Instagram downloading.
6. **Pixabay API** if stock returns: per-project selected assets only,
   provenance record per asset. Pexels new keys currently paused.
7. **Documenso** (AGPL, separate service) for client authorisation
   agreements only — per-reel approval stays ProofCut's hash-bound record.
8. **Sentry free** at pilot launch (1 seat, replay off, scrub prompts);
   PostHog after pilots. Semgrep CE later for ProofCut-invariant rules
   or if the repo goes private.

## Deferred / rejected

- **Remotion**: custom licence, free only ≤3 people; automators pay
  per render at 4+. Cost cliff — prototype only while eligible.
- **WhisperX**: NC alignment-model traps + gated pyannote; only for
  proven karaoke/diarization need.
- **PySceneDetect/librosa/OpenCV Python worker**: only if FFmpeg
  `scdet` fails golden tests or beat-sync is validated.
- **Motion Canvas**: MIT but dormant. **Vitest migration**: churn vs
  working Bun suite. **Plausible**: no free cloud, wrong job.
- **Unsplash API** (hotlinking vs MP4 render), **Openverse video**
  (images/audio only), **YouTube downloading** (policy-prohibited).

## Acceptance gates

- Security workflow green on PR + weekly; alerts triaged with reasons;
  gitleaks zero un-baselined secrets before becoming required.
- Dependabot PRs touch only manifests/lockfile/workflows, CI runs.
- Each adoption above lands with its golden-set/acceptance tests from
  the research report before any quality claim is made.
