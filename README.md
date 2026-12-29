# ProofCut

**Drafts with receipts.** AI reel studio for creators and PR agencies:
topic-to-reel generation, Full Auto with a Creative Powerhouse
anti-repetition engine, Upload to Reel (up to 3 GB, chunked), an Agency
Client Library with creator authorization records and two-stage approval,
a timeline/caption editor, measured export QA, and a behind-the-scenes
process panel showing backend stages, provider attempts and repairs.

Agency drafts wait for human approval; in Personal Mode approval is
optional for the owner's own drafts. **Auto-publish is off in both modes.**
Evidence is labelled with sample sizes (`n=`), licence status is recorded
per asset, and nothing is presented as measured when it was not.

## What it is / is not

- The Knowledge Book is a **learned editing-style library** distilled from
  measured creator videos — not a proprietary ML model. Guidance from
  `n<10` is a soft suggestion, never a rule.
- Profile counts: **62 profiles are bundled in this repo**
  (`src/data/distilledProfiles.ts`, 8–9 Dec 2026 batches); **89 were
  measured locally** by 11 Dec 2026 (29 niches at n=3, parenting at n=2),
  with aggregation pending the final video. Do not claim 89 in-repo.
- Demo/sample data is labelled as such in the UI; live generation needs
  provider keys (below). Keyless runs fail honestly with stage errors —
  no fake drafts.

## Modes: Personal first, Agency hardening next

ProofCut currently runs **Personal Mode first** (owner's personal
environment): rights/licence problems show as warnings
("Personal mode — rights not verified") with the owner's typed
attestation recorded in the audit log, instead of hard blocks on
the owner's own drafts. Switch modes in the banner/Settings select
(stored locally; agency is the safe default).

**Agency / Commercial mode keeps every gate**: unknown-licence
commercial export blocked, creator approval requires a single-use
token (staff attestation alone cannot approve), fail-closed API
auth, workspace isolation. Agency-owned drafts can never be decided
through the personal path. Human approval is required in Agency
mode and optional in Personal Mode; auto-publish is off in both.

Roadmap (~1 month): commercial/security hardening for agency sale —
licence/pricing decisions, hosted auth, signed desktop, pilot
evidence. Personal mode is not a commercial-compliance claim.

## Sourcing, music and voice — honest labels

- **Downloader lane exists.** A yt-dlp downloader lane is present for
  YouTube/Instagram clip sourcing (system yt-dlp, `PROOFCUT_YTDLP_PATH`,
  or a lazily downloaded SHA-256-verified copy). Clips from
  YouTube/Instagram are **licence unknown** — not cleared, and a credit
  line is attribution, not permission.
- **Agency mode: downloader default OFF, reference-only.** In Agency /
  Commercial mode the yt-dlp lane is off by default and reference-only;
  it does not supply commercial export footage. **Personal Mode:
  explicit opt-in only** — the owner must explicitly opt in, with the
  licence-unknown warning and typed attestation recorded.
- **Music is Openverse Audio, licence-filtered.** Agency mode filters
  to CC0/CC-BY/CC-BY-SA at sourcing time (NC/ND/unknown filtered out,
  rechecked locally); Personal Mode records NC/ND honestly with
  warnings. Licence, creator, source page and the API attribution
  string are recorded per track; a CC-BY credit must ship with the
  reel. Selection is by **mood/BPM only** (metadata plus measured
  tempo/energy): there is **no musical key detection and no
  key-matching** — tracks are not key-matched to anything.
- **Voice: edge-tts is not local synthesis.** edge-tts is Microsoft's
  online Edge voice service reached through a locally installed CLI —
  the CLI is local, the synthesis is Microsoft's online service, not
  local or offline synthesis, and the script text goes to that service
  when the fallback runs. Kokoro is not present and Piper is
  detection/listing only: neither Kokoro nor Piper is a default or in
  the default voice chain (human take, then ElevenLabs paid, Gemini
  TTS, edge-tts, then text-led).

## Workspace identity (hosted / multi-user)

Single-owner local use needs no identity config. For hosted or
multi-user agency use, set per-user tokens + explicit membership
(PR59); workspace routes then fail closed for non-members, viewers
are read-only, and only owners issue creator approval tokens:

```bash
PROOFCUT_USER_TOKENS="alice:<token>,bob:<token>"
PROOFCUT_WORKSPACE_MEMBERS="ws_alpha:alice:owner;ws_alpha:bob:viewer"
```

Creator review links stay capability-token scoped to one clip and
close immediately on authorization revocation. Export manifests are
sealed before rendering from referenced assets only, persisted with
the output SHA-256, and rechecked at delivery. See
`docs/security-pr59.md`.

## Run locally

Prerequisites: Node.js 20+, Bun (tests), FFmpeg on PATH for rendering.

```bash
bun install
npm run dev        # Express API + Vite client (tsx server.ts)
```

## Verify

```bash
npm test           # bun test src server desktop
npm run typecheck  # tsc --noEmit
npm run build      # vite build
npm run ci         # typecheck + test + build
```

CI workflow file is prepared locally; the GitHub App lacks workflows permission, so the owner adds `.github/workflows/ci.yml` via the GitHub web UI. Until then `npm run ci` is the reproducible gate. Electron is 45.7.0 (builder 26.18); desktop builds are unsigned test builds.

## Providers and environment

Free providers first; every seat skips cleanly without its key. Add your
own keys in `.env.local` / AI Studio Secrets — never commit them.
See `.env.example` for names. Main seats: `GEMINI_API_KEY`,
`GROQ_API_KEY`, `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`,
`OPENROUTER_API_KEY`; optional paid Meta fallback `MODEL_API_KEY`.
Stock: `PEXELS_API_KEY`, `PIXABAY_API_KEY`. Music: Openverse Audio
(keyless, licence-filtered as above). Voice fallback: edge-tts CLI
(Microsoft online service, as above). Agency account connection:
`YOUTUBE_OAUTH_CLIENT_ID/SECRET`, `META_APP_ID/SECRET` (your own free
developer apps). The yt-dlp YouTube/Instagram downloader lane above is
separate from account connection and stays licence unknown.

## Desktop

Electron prototype with auto-update config (unsigned test builds;
SmartScreen warning expected). See `docs/desktop-app.md`.

```bash
npm run desktop:dev
npm run desktop:dist:win-arm64
```

## Docs

`docs/` — design system (`v12-definitive-design.md`, `proof-slate.md`),
Powerhouse (`powerhouse.md`), agency library, export/guard audits,
owner decisions still open (licence, pricing, internal docs).

Licence: not yet decided by the owner — no licence is granted by this
README. Pricing: TBD by owner.
