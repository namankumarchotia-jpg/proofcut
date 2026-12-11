# Owner decisions pending (Naman/Shiv) — options prepared, nothing decided here

1. **Licence stance** for the now-public repo: explicit "all rights reserved"
   (recommended for a sell-ready commercial product) vs MIT/Apache-2.0.
   No LICENSE file added until decided. README draft prepared locally.
2. **Internal docs visibility**: MOVE_TO_NEW_ACCOUNT.md, IMPLEMENTATION_R13.md,
   IMPLEMENTATION_R15_GEMINI.md are world-readable (secret names only, no
   values). Keep or remove; removal cannot recall clones/forks.
3. **Windows distribution**: add GitHub Actions workflow file (owner via web
   UI or workflows permission), approve first GitHub Release, decide
   Authenticode signing (paid) and FFmpeg bundling/LGPL-libx264 stance.
4. **Cloudflare seat**: confirm CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID
   added in AI Studio Secrets (check provider-health panel only).
5. **Secrets rotation** after 8 Dec Secrets-panel readout exposure.
6. **Pricing, voice cloning, publish flow, pilot clients**: owner choices;
   auto-publish stays off and human approval stays required meanwhile.
7. **Electron 45.7.0 installed; signing/ARM verification**: plan + Windows ARM64 verification gate in
   docs/desktop-app.md; bump not applied unverified.
