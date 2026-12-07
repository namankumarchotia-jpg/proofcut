/**
 * Failure-mode catalogue entries that live in code. Modes #1–#25 are in the Round 3
 * capture, which is not in this repository, so only #26 is defined here.
 */
export const FAILURE_MODE_26 = {
  id: 26,
  name: 'Provider overloaded',
  symptom: 'HTTP 500, 503 or 504 from the model provider',
  automaticAction: 'Retry the same model, then use the next model in the chain',
  humanAction: 'None',
  userMessage: (fallbackModel: string | null): string =>
    fallbackModel ? `Gemini is busy — retried, then used ${fallbackModel}.` : 'Gemini is busy — retried, and no fallback model answered.',
} as const;
