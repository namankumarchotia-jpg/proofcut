# Meta Model API provider (paid, opt-in)

ProofCut's Multi-LLM chain is now:

Gemini → **Meta Model API (muse-spark-1.3)** → OpenAI → Grok → OpenRouter free models

## Turning it on

1. Create your own key in the Model API dashboard at dev.meta.ai.
2. In AI Studio, add it under Settings > Secrets with the name `MODEL_API_KEY`
   (alias `META_MODEL_API_KEY` is also accepted; `MODEL_API_KEY` wins if both are set).
   On desktop, put it in local `.env` instead. Never paste the key in chat or commit it.
3. Restart / reload the app. The provider list will show Meta as configured; use its
   Test button to verify live access.

## Cost warning

This is a **paid** provider. Usage bills to your Meta Model API account. It is only
attempted when Gemini has failed (for example HTTP 429) and a key is present.

## Without a key

Nothing changes. The chain skips Meta cleanly and logs
`meta/muse-spark-1.3: skipped (no MODEL_API_KEY — optional paid provider)`,
then continues to OpenAI/Grok/OpenRouter exactly as before.

## Notes

- Endpoint: `POST https://api.meta.ai/v1/chat/completions` (OpenAI-compatible).
- Text only in this wiring: image/vision stages skip Meta, like Grok/OpenRouter.
- Unsupported OpenAI params (`stop`, `logit_bias`, `logprobs`) are never sent;
  temperature is left unset (API default).
