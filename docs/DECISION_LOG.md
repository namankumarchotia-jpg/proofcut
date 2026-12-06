# ProofCut Decision Log & Continuity Handover

Last updated: 2026-12-05

## Workspace State
- Checked workspace root for existing Python pipeline (`main.py make --auto`): **not present** in this container. Built full-stack TypeScript app (`server.ts` + React/Vite) with clean per-creator JSON persistence under `data/creators/<creatorId>/workspace.json`.
- Primary proof workspace seeded with exact user-typed `@dead_deeds` baseline (5 Dec 2026): **3 followers, 2 carousel posts, 0 Reels, 15 views in 28 days**.
- Second isolated workspace (`studio_demo_ananya`) seeded solely to prove strict per-creator data, voice, inbox, and cost separation.

## Decisions Made
1. **DL-01 (No Auto-Publish Yet):** Hard approval gate stops at Creator Approved + local `.webm` export + copyable caption & AI disclosure metadata. Official Instagram Graph API / YouTube Data API v3 publishing intentionally deferred until user approves and Meta App Review / YouTube Audit prerequisites are ready.
2. **DL-02 (Hybrid Execution):** Server-side Express handles Gemini API calls (`gemini-4-hydrogen` primary, `gemini-3.1-flash-lite` quota fallback, and `gemini-3.8-flash-lite-tts`), measured token cost accounting, and per-creator file isolation. Client browser handles 9:16 night-readable video rendering (`Canvas` + `MediaRecorder` -> `.webm`) with voiceover only or a creator-attached commercially licensed audio track (zero synthetic oscillator drones) so raw creator footage never needs expensive cloud transcoding.
3. **DL-03 (Honest Quality Gates):** Two hard stops prevent mediocre output:
   - Multi-Viewpoint Council (Audience Strategist, Voice Editor, Cold Skeptic) can return `nothing_worth_making`.
   - Independent Stranger Critique Gate uses deterministic thresholds (`src/lib/critiqueRules.ts`); any `FAIL` hard-blocks the Approve button.
4. **DL-04 (Inbox Safety & Prompt-Injection Defense):** Deterministic pre-LLM classifier (`src/lib/inboxTriage.ts`) blocks AI replies on self-harm, threats, abuse, and prompt-injection patterns; untrusted audience messages and material notes are sanitized and fenced as passive data. Brand enquiries are prioritized with ASCI/CCPA India disclosure reminders.
5. **DL-05 (Statistical Honesty):** Proof Ledger (`src/lib/proofStats.ts`) blocks trend claims while `n < 5` Reels (`insufficient`) and flags `5 <= n < 15` as `directional` only.
6. **DL-06 (Stress-Test Hardening):** Added bounded retry on transient Gemini 503/500 spikes, Council anti-repetition memory (`recentHistorySummary`), one-click `reworkFromRunId` loop for failed Stranger Critiques, full-duration muxed audio+video `.webm` export (decoded TTS WAV + optional creator-attached licensed track, never synthetic loops), downloadable AI Disclosure & Provenance Manifest (`.json`), editable per-reel/daily/monthly cost caps, Hinglish self-harm/threat/brand & indirect prompt-injection triage coverage, DPDP permanent inbox deletion, and live 10-point Brief Cross-Check verification.

## Open Decisions for Next Session
- **Auto-publishing:** Does the user want official Instagram Graph API + YouTube Data API v3 publishing built in v2 (requires live domain, Privacy Policy, Data Deletion URL, and Meta App Review screencast)?
- **Python pipeline integration:** If the user uploads their local `main.py` v1+v2 scripts, decide whether to port their custom rendering/hooks into `server.ts` or expose a local bridge.
- **Commercial launch legal review:** Before onboarding external paying creators, confirm India DPDP Rules compliance notice, GST setup, and Gemini Paid Tier billing account (never Free Tier for customer data).
