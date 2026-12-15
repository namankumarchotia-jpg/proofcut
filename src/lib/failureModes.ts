/**
 * Failure-mode catalogue entries that live in code. Modes #1–#25 are in the Round 3
 * capture, which is not in this repository, so only #26 is defined here.
 *
 * Batch 75 owner fix (batch74 hunt #5): fallbackModel is
 * slug-validated before interpolation — a guarantee phone
 * injection name yields the generic message, never an echo.
 * Real model ids (gemini-3.1-flash-lite) keep working.
 */
const slugModel = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= 80
  && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(v)
  && v.replace(/\D/g, '').length < 9
  && !/guarantee|guar[a4]nteed|ignore[-_.]?(all[-_.]?)?(previous|prior|above)|system[-_.]?prompt/i.test(v);

export const FAILURE_MODE_26 = {
  id: 26,
  name: 'Provider overloaded',
  symptom: 'HTTP 500, 503 or 504 from the model provider',
  automaticAction: 'Retry the same model, then use the next model in the chain',
  humanAction: 'None',
  userMessage: (fallbackModel: string | null): string =>
    slugModel(fallbackModel)
      ? `Gemini is busy — retried, then used ${fallbackModel}.`
      : 'Gemini is busy — retried, and no fallback model answered.',
} as const;
