# Release readiness — autonomous programme, 9 Dec 2026

## Verified
- 568 unit tests pass, TypeScript clean, Vite build succeeds (main chunk ~404 kB).
- Approval gates fail closed: critique, lint, pacing, hook,
  agency two-stage + client token, fingerprint binding. Auto-publish OFF.
- Server render: 1080x1920 H.264 MP4, probe QA, loudnorm target -14 LUFS,
  edit-plan transitions/zoom/caption-style execution with
  honest executed vs recorded-only report.
- Upload: chunked, resumable, SHA-256 chunk verification, beat/shot/silence snap.
- Desktop: loopback + per-launch token, DevTools off packaged, honest encoder.
- ML: 47 measured profiles, taxonomy 44 techniques (15 implemented /
  22 partial / 7 missing), LOO evidence documented without predictive claims.

## Not yet / owner-gated
- Live end-to-end generation retest by Shiv (pull main first).
- Visual pass (44px floor, Studio density, demo nav, taxonomy panel).
- Electron 45.7.0 installed; signing/ARM verification + Windows ARM64 verification; unsigned, no Release,
  workflow file owner-added. FFmpeg bundling/LGPL decision.
- Licence/README/internal-docs decisions (docs/OWNER_DECISIONS.md).
- Cloudflare seat confirmation; secrets rotation.
- Distillation queue: 42 profiles quota-paced 9/10/11 Dec 13:45 IST batches;
  health-wellness n=0 until Huberman analyses land. No metrics invented.

## Demo/pilot verdict basis
Sell-ready for a supervised demo/pilot with the caveats above stated plainly.
Not ready for unattended public launch or paid distribution until owner
decisions, signing/packaging, and live retest are done.

## Update — 9 Dec 2026 (later)
- Media/BGM sourcing infrastructure removed at Shiv's direction: Media
  Sources hub, yt-dlp lane, BGM search/selection/attachment, credit
  overlay/description, and rights-attestation gating are gone. Core
  generation (incl. Pixabay/Openverse stock visuals), Upload to Reel,
  Full Auto, agency workspaces/authorization/approval, distillation and
  desktop remain. Generated reels carry voice/captions only.

## Update — 11 Dec 2026 (PR59 security closure)
- Workspace identity/membership, creator revocation gate, immutable
  asset identity, authoritative persisted export manifest with
  delivery recheck, adversarial HTTP tests. See docs/security-pr59.md.
- Still owner-gated: licence/pricing, CI workflow file, secrets
  rotation, live E2E proof, pilot evidence.

Verified: `npm run ci` exit 0 — 801 tests pass / 0 fail (98 files), typecheck + claims clean, Vite build succeeds, Playwright visual QA 4/4.
