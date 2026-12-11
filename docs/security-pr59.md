# PR59 security closure (11 Dec 2026)

Closes the ChatGPT PR58 audit gaps. Base: main `10f94122` (PR #60).

## Workspace identity / membership
`server/workspaceIdentity.ts`. Opt-in via `PROOFCUT_USER_TOKENS` +
`PROOFCUT_WORKSPACE_MEMBERS` (see README). When configured:
non-member workspace access 403, missing/wrong identity 401, viewer
read-only, editor mutate, owner-only creator-token issuance and
workspace deletion, creator list filtered to memberships, workspace
creation requires pre-configured owner membership (no squatting).
Internal agency decisions require owner/editor identity; client
decisions remain capability-token scoped. Unconfigured = legacy
single-owner local shape (loopback/desktop/shared-token gates).
Honest limit: tokens are bearer secrets issued out-of-band; there is
no signup, password reset, MFA, or session UI yet.

## Creator journey revocation
`server/creatorReviewGate.ts` gates review info, preview, and client
decision on: token valid + clip `pending_client_approval` +
authorization still active + content fingerprint unchanged since
internal approval. Tokens issue only after internal approval.
Revoking/removing authorization invalidates outstanding tokens
immediately (`invalidateClientApprovalTokens`).

## Immutable asset identity, fail-closed
Material ids are server-assigned UUIDs. Identity fields
(id/origin/source/licence/credit/commercial flag/media/source URL)
are immutable via PUT (409 `ASSET_IDENTITY_IMMUTABLE`); corrections
add a new asset. Registry: missing/`unknown` id or conflicting
identity for one id flags the entry and forces
`commercialAllowed=false`; rights gate blocks identity-flagged
assets from commercial export.

## Authoritative manifest
Manifest v2 sealed **before** rendering from referenced assets only
(`usedCreatorMaterialIds` + scene `visualAssetIds`); missing
referenced assets block agency export pre-render. Persisted as
`pendingExportManifest`, finalized with output filename + SHA-256 +
measured QA into `lastExport.manifest`. Delivery (`/media`,
`/videos`, `/audio`) rechecks fingerprint, identity drift, and file
bytes against the sealed hash; agency blocks, Personal warns.

## Adversarial HTTP tests
`server/pr59Security.test.ts` spawns the real server and attacks it:
unauthenticated enumeration, cross-workspace access, viewer mutation,
workspace squatting, identity-field mutation, revocation killing
preview+decision, tampered delivered bytes vs sealed manifest.
Plus unit tests for identity, creator gate, registry, manifest.

## Claude medium follow-ups (64.5/100 review)
- Mode hardening: loopback owner context requires socket peer
  loopback AND no forwarding headers (trust-proxy cannot mint
  owner); desktop/API token compares are constant-time.
- Creator token out of URL: review link carries token in the URL
  fragment (never sent to server/logs), page sends it as
  `x-proofcut-review-token` header; query-string tokens rejected.
  Creator-review + decision routes rate-limited (30/min/client).
- `captionQc` wired into render export QA checks (agency blocks on
  caption errors, Personal warns via gate warnings).
- `PROOFCUT_REQUIRE_API_TOKEN=1` wins over the preview opt-out and
  is honoured at boot check too.
- Route-level adversarial HTTP tests expanded (viewer token issue,
  internal decision without identity, query-token rejection).

## Still owner-gated
Licence/pricing, CI workflow file (GitHub App lacks workflows
permission), secrets rotation, live E2E generation proof, pilot.

Verified: `npm run ci` exit 0 — 801 tests pass / 0 fail (98 files), typecheck + claims clean, Vite build succeeds, Playwright visual QA 4/4.
