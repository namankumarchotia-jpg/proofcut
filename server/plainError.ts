/**
 * Plain client errors (Round 3): raw err.message used to be returned to
 * clients from ~69 route handlers — leaking filesystem paths, provider
 * payloads and internals. Now the detail is logged server-side and the
 * client gets the route's plain fallback sentence.
 *
 * Exception: messages that are clearly written for the user (short,
 * sentence-like, no paths/URLs/env names/stack fragments) pass through,
 * because many domain errors ("Creator workspace not found.",
 * authorization verdicts, cost-cap explanations) are the useful copy.
 * Anything suspicious falls back.
 */
const LEAK_PATTERNS = [
  /\/[a-z0-9._-]+\/[a-z0-9._/-]+/i, // filesystem-ish path
  /[A-Z][A-Z0-9_]{3,}(_KEY|_TOKEN|_SECRET|_ID)\b/, // env var names
  /https?:\/\//i,
  /\b(at Object|at async|node:internal|ECONN|ENOENT|EACCES|EPERM)\b/,
  /[{}\[\]]/, // JSON / stack fragments
  /\bBearer\b/i,
];

export function plainErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message.trim() : '';
  if (!raw || raw.length > 240) return fallback;
  if (LEAK_PATTERNS.some((re) => re.test(raw))) return fallback;
  // User-facing copy is sentence-like; bare codes/identifiers are not.
  if (!/[a-z]{3,}\s+[a-z]{2,}/i.test(raw)) return fallback;
  return raw;
}

interface JsonResponse {
  status: (code: number) => { json: (body: Record<string, unknown>) => unknown };
}

/** Log detail server-side, send plain error to the client. */
export function sendPlainError(
  res: JsonResponse,
  status: number,
  err: unknown,
  fallback: string,
  extra: Record<string, unknown> = {}
): void {
  console.error(`[${status}] ${fallback}`, err instanceof Error ? err.message : err);
  res.status(status).json({ error: plainErrorMessage(err, fallback), ...extra });
}
