# Free Multi-LLM fallback providers

ProofCut's text chain (8 Dec 2026): Meta muse-spark-1.3 first **only** when
`MODEL_API_KEY` is set (paid, opt-in — unchanged), then Gemini (text:
Flash-Lite first; vision: primary first), then the free seats below in ranked
order, then paid OpenAI/Grok last. Every seat is skipped cleanly when its
secret(s) are absent — no key is bundled, and nobody can add a key for you:
you create each key yourself and add it in **AI Studio Settings > Secrets**
(or local `.env` on desktop). Never paste a key in chat.

| Order | Provider | Sign up / create key | Secret name(s) to add | Model used | Free limits (verified 8 Dec 2026) |
|---|---|---|---|---|---|
| Free #1 | Groq | https://console.groq.com/keys | `GROQ_API_KEY` | `openai/gpt-oss-120b`, then `openai/gpt-oss-20b` | 30 RPM / 1,000 req/day per model |
| Free #2 | Cloudflare Workers AI | https://dash.cloudflare.com (Workers AI → API token; copy your Account ID) | `CLOUDFLARE_API_TOKEN` **and** `CLOUDFLARE_ACCOUNT_ID` (both required) | `@cf/openai/gpt-oss-20b` | 10,000 Neurons/day, resets 00:00 UTC, no surprise billing |
| Free #3 | OpenRouter | https://openrouter.ai/keys | `OPENROUTER_API_KEY` | `openrouter/free` router + free backups | 20 req/min, 50 req/day on free models |
| Free #4 | SambaNova | https://cloud.sambanova.ai | `SAMBANOVA_API_KEY` | `gpt-oss-120b`, then `gemma-4-31B-it` | 20 req/day per model; Preview, last-resort spillover |

Notes:

- One key per provider. Free quotas are per project/account — extra keys do
  not raise them and are not used.
- After adding secrets, pull the latest code in AI Studio, then use
  Setup & Health → Test on each provider to verify live access.
- SambaNova models are labelled Preview / not-for-production by SambaNova;
  the seat exists only as spillover when every other free seat is exhausted.
- Cloudflare JSON mode on `@cf/openai/gpt-oss-20b` is unverified, so ProofCut
  sends prompt-only JSON instructions there (same as OpenRouter/Meta) and
  relies on its own parse/repair path.
