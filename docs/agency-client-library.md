# PR Agency Client Library

ProofCut's agency workflow, built for how PR agencies actually work: the
creator pays the agency to clip the creator's own videos and post them on
social media. The agency keeps no clip arsenal on a device — the library
lives on the client's YouTube/Instagram, and ProofCut holds server-side
records of clients, authorizations, library items, clip plans/drafts, and
approvals.

Find it in the app: **Production & Queue → Agency Clients**.

## How the workflow works

1. **Add the client.** Creator name, YouTube channel and/or Instagram
   handle, campaign name.
2. **Record authorization.** Who authorised the agency (the creator or
   their representative), which platforms are in scope (YouTube and/or
   Instagram), and an expiry date. This is enforced on the server: no
   authorization, an expired authorization, or a platform outside scope
   blocks every clip action with a plain-language 409. Renewing is an
   edit on the client card.
3. **Register library items.** Paste the client's video/reel URL (plus
   title and duration if known). This is a metadata record only — nothing
   is scraped or downloaded, and the item is labelled `metadata_only`
   (or `import_pending` once official OAuth config exists). The footage
   stays on the client's account.
4. **Pick a clip segment.** Start/end seconds (validated against the
   known duration), topic, caption note, optional learned pacing style
   (n=1 labelled), and a credit name (defaults to the client).
   - **Without a file** you get a *clip plan*: segment, topic, credit,
     description, and the authorization snapshot recorded — but no
     footage, and nobody can approve it.
   - **With the client's file supplied** (the agency's own export/copy),
     ProofCut trims the segment with FFmpeg, reframes to 9:16 (540×960),
     segments scenes by pacing plan, and drafts hook/captions/checks via
     the Upload to Reel machinery. Media is not AI-analysed; captions are
     deterministic templates. That honesty is labelled in the UI.
5. **Two-stage approval.** Agency internal approval first, then the
   creator client's decision is recorded. Approval unlocks
   download/manual posting only. **Auto-publish is always OFF.**
6. **Audit trail.** Every client, library item, clip, and decision writes
   an audit event with the authorization and source attached.

## Credits (creator / organisation)

Every agency clip and every meme/commentary excerpt carries a credit:

- **Credit name field** — creator or organisation; defaults to the client
  name (agency flow) or source name (excerpt flow).
- **Small-font bottom overlay** — `Credit: <name>` rendered at the bottom
  of the 9:16 preview and recorded on the draft for export.
- **Auto-generated description** — caption/topic plus `Credit: <name>`,
  `Source: <link>`, and the attribution note, shown in the approval
  centre so approvers see exactly what will be posted.

> **Credit is attribution, not permission.** Permission comes from client
> authorization (agency flow), your own footage, a Creative Commons
> licence, or your own attested fair-use check (excerpt flow). Adding a
> credit never turns an unauthorised clip into an authorised one, and
> ProofCut provides no downloader/scraper for arbitrary videos.

## Official account connection (OAuth) — what Shiv must add

Real account connection uses official, creator-granted OAuth. The creator
grants access to their own channel/account; ProofCut would then list only
that account's media. Until the developer-app secrets exist, the UI shows
each platform as **not connected** with the exact secret names — a
connection is never faked, and no media listing is invented.

Both developer apps are free and must be created by Shiv himself; keys go
in **AI Studio Secrets**, never in chat or code.

### YouTube

1. Google Cloud Console → create a project (free).
2. Enable **YouTube Data API v3**.
3. Create an **OAuth 2.0 Client ID** (Web application).
4. Add in AI Studio Secrets:
   - `YOUTUBE_OAUTH_CLIENT_ID`
   - `YOUTUBE_OAUTH_CLIENT_SECRET`

Note: `YOUTUBE_API_KEY` / `YOUTUBE_CLIENT_ID` alone are not OAuth and do
not connect a creator's account.

### Instagram

1. Meta for Developers → create an app (free).
2. Add **Instagram Graph API** (creator/business accounts).
3. Add in AI Studio Secrets:
   - `META_APP_ID`
   - `META_APP_SECRET`

Note: `INSTAGRAM_ACCESS_TOKEN` alone is a manual token, not an account
connection flow.

## What works before vs after the keys

**Before keys (today):** client workspaces, authorization records and
expiry/platform enforcement, library metadata, clip plans, file-supplied
clip drafts with trim + 9:16 reframe + pacing scenes + credits +
description, two-stage approval, audit trail. Footage arrives only as a
file the agency supplies.

**After keys:** the OAuth start/callback flow can be enabled so a creator
grants access and their channel/account media lists directly in the
library (`import_pending` items become importable through the official
API). That step needs the real credentials to build and test against, so
it is deliberately not faked in advance; config detection already reports
readiness per platform in the Agency Clients tab and at
`GET /api/creators/:id/agency/oauth-status` (secret names only, never
values).

## Hard rules that stay

- No scraping or downloading from YouTube/Instagram, authorised or not —
  footage comes from supplied files or, later, official creator-granted
  API access.
- No valid authorization = no clipping. Expired = renew first.
- Human + client approval before posting; auto-publish OFF.
- Voiceover has no digits and is never the on-screen text; captions are
  never read aloud.
- Licence/authorization status is recorded honestly on every draft;
  ProofCut does not independently verify agency agreements.
