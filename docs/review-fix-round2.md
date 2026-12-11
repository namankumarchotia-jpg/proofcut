# Review-fix round 2 (11 Dec 2026)

From Claude (5.5/10) and ChatGPT (6.4/10) code+snapshot reviews.

- README rewritten (was AI Studio boilerplate); `npm test` /
  `npm run typecheck` / `npm run ci` scripts + GitHub Actions CI.
- Profile counts reconciled: 62 in-repo vs 89 measured locally.
- Knowledge Book positioned as learned editing-style library, not ML.
- Export QA hard gate (`exportQaGate`): fail/unmeasured dimensions or
  size block export. Asset rights gate (`assetRightsGate`): unknown
  licence and non-commercial licences block commercial export; CC-BY
  requires attribution credit.
- Agency approval token expiry/single-use and revocation tests.
- State-driven UI audit helper + surface checks (loading/empty/error).

Still owner/live-gated: live E2E generation proof, licence, pricing,
usability test, agency pilot, desktop signing.

Claude code+snapshot re-review (5.3) and ChatGPT Think (5.8) additions:
- Async FFmpeg render (execFile promisified; encode no longer blocks
  the event loop), claims-vs-data CI check (`npm run check:claims`
  fails on profile-count mismatch), unknown-licence approval disabled
  without typed acknowledgement (API 409), snapshot chip-wrap CSS,
  desktop autoDownload off until signed, tokenWiring ESM __dirname fix,
  esbuild ^0.28 peer fix (npm install dry-run clean).
- Fail-closed non-loopback API auth by default (503 without token;
  explicit PROOFCUT_ALLOW_UNAUTHENTICATED_API=1 opt-out for
  platform-gated previews), workspace isolation tests (path traversal
  ids rejected), creator approval requires single-use expiring token
  (staff attestation alone 403).
- Electron 33 -> 45.7.0, electron-builder 25 -> 26.18.0 installed and
  desktop main bundles; installer/signing still owner-gated.
- CI workflow file (.github/workflows/ci.yml) prepared locally; the
  GitHub App lacks workflows permission, so owner adds it via web UI.
