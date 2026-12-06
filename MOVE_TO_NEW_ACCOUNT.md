# Move to a New AI Studio Account & Portable Export Guide

This guide explains how to migrate ProofCut to a new AI Studio account or separate environment.

---

## 1. Secrets Configuration (By Name Only)

Never paste or store secret values in your repository or code. Re-add the following secret names in your new AI Studio project / environment:

- `GEMINI_API_KEY` — **Required exact name** for the pipeline (note: the legacy `USER_GEMINI_API_KEY` is not required when the primary platform key is present).
- `OPENAI_API_KEY` — Multi-LLM Fallback #2 (gpt-4o-mini).
- `OPENROUTER_API_KEY` — Multi-LLM Fallback #4 (Free models).
- `XAI_API_KEY` or `GROK_API_KEY` — Multi-LLM Fallback #3 (grok-3-mini).
- `YOUTUBE_API_KEY` or `YOUTUBE_CLIENT_ID` — YouTube Shorts manual handover.
- `ELEVENLABS_API_KEY` — *Must be on a paid plan* for commercial use (Free tier is non-commercial).
- `ANTHROPIC_API_KEY` — Intentionally skipped (paid model; not in multi-LLM council).
- `PEXELS_API_KEY` — Intentionally skipped (stock footage covered by Openverse and Pixabay).

---

## 2. Third-Party & External Services Reconnection

1. **Buffer**: Reconnect inside Setup & Health by providing your `BUFFER_ACCESS_TOKEN` or signing in. Manual scheduling works locally without it.
2. **Cardboard MCP**: Remote MCP at `https://mcp.cardboard.ai/mcp` (Streamable HTTP, OAuth). Sign in at `cardboard.ai` when prompted. FFmpeg runs as local fallback when disconnected.
3. **Descript, Google Docs, Notion**: Each requires its own sign-in or API token configuration in Setup & Health. ProofCut's built-in script step and FFmpeg serve as local fallbacks.

---

## 3. Human Voice Takes & Workspace Data

- **Human Voice Takes**: Recorded voice takes are stored locally in browser `localStorage` (`proofcut.human-voice-take.<projectId>`). They **do not carry across accounts** and must be re-recorded on a device with a working microphone.
- **Saved Reels & Workspaces**: Local workspaces (`data/creators/<id>/workspace.json`) are scoped per account environment. Export full JSON backups from Setup & Health before migrating.
- **Cover JPG Assets**: The cover JPG assets in `src/assets/images/` (`late_night_desk_mumbai`, `empty_metro_platform_night`, `rain_street_chai_stall`) are stored locally; ensure they are included or uploaded during repo import.
