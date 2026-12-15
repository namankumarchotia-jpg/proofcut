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
 *
 * Batch 49A owner fix (batch48 hunt item 2): identifier/credential/
 * path patterns fall back too. Sentence-like messages carrying a
 * phone/email/OTP/password/token/Windows path used to pass verbatim,
 * a sensitive fallback was returned verbatim, and apiNotFoundBody
 * echoed the full path+query. All three now fail closed.
 */
const INVISIBLE_RE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const DIGIT_RANGES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });

const SPELLED_DIGITS = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
export function plainErrorSensitiveHit(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  const normalized = text.normalize('NFKC').replace(/./gu, (ch) => DIGITS[ch] ?? ch);
  // Batch 78 (batch77 hunt #4): spelled-out phone runs and leet
  // guarantee/clearance claims are sensitive like digit scripts.
  if (SPELLED_DIGITS.test(text)
    || /\bguarantee[ds]?\b|guar[a4]nteed/i.test(text)
    || /\b(all rights cleared|rights cleared|clearance granted|fully cleared)\b/i.test(text)) return true;
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalized.match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|passwd|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    || /\b(secret|token|api[_-]?key|bearer)\b\s*[:=]?\s*\S+/i.test(text)
    || /[A-Za-z]:\\/.test(text)
    || /^[a-z][a-z0-9+.-]*:\/\/[^/@\s]+@/i.test(text.trim());
}

const LEAK_PATTERNS = [
  /\/[a-z0-9._-]+\/[a-z0-9._/-]+/i, // filesystem-ish path
  /[A-Z][A-Z0-9_]{3,}(_KEY|_TOKEN|_SECRET|_ID)\b/, // env var names
  /https?:\/\//i,
  /\b(at Object|at async|node:internal|ECONN|ENOENT|EACCES|EPERM)\b/,
  /[{}\[\]]/, // JSON / stack fragments
  /\bBearer\b/i,
];

const GENERIC_FALLBACK = 'Something went wrong. Try again.';

function safeFallback(fallback: unknown): string {
  if (typeof fallback !== 'string' || !fallback.trim() || fallback.length > 240
    || INVISIBLE_RE.test(fallback) || plainErrorSensitiveHit(fallback)
    || LEAK_PATTERNS.some((re) => re.test(fallback))) {
    return GENERIC_FALLBACK;
  }
  return fallback;
}

export function plainErrorMessage(err: unknown, fallback: string): string {
  const safe = safeFallback(fallback);
  let raw = '';
  try { raw = err instanceof Error ? err.message.trim() : ''; } catch { raw = ''; }
  if (!raw || raw.length > 240 || INVISIBLE_RE.test(raw)) return safe;
  if (plainErrorSensitiveHit(raw)) return safe;
  if (LEAK_PATTERNS.some((re) => re.test(raw))) return safe;
  // User-facing copy is sentence-like; bare codes/identifiers are not.
  if (!/[a-z]{3,}\s+[a-z]{2,}/i.test(raw)) return safe;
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
  let detail: unknown = 'unreadable error';
  try { detail = err instanceof Error ? err.message : err; } catch { /* keep marker */ }
  console.error(`[${status}] ${safeFallback(fallback)}`, detail);
  res.status(status).json({ error: plainErrorMessage(err, fallback), ...extra });
}

/**
 * Unknown /api/* must be JSON 404, never the SPA HTML fallback.
 * Batch 49A: the requested path/query is never echoed — it can carry
 * a phone number, OTP or token straight back to the client/log.
 */
export function apiNotFoundBody(_pathname?: unknown): { error: string; code: string } {
  return { error: 'No such API route. Check the address and try again.', code: 'API_NOT_FOUND' };
}

/**
 * Malformed/oversized JSON bodies get the same plain JSON error shape
 * as every other route, not Express's default HTML error page.
 * Returns null for errors that are not body-parser errors.
 * Batch 49A: a forged `type` field alone is not trusted — the
 * matching body-parser status (400/413) must be present too.
 */
export function jsonBodyError(err: unknown): { status: number; error: string; code: string } | null {
  const e = err as { type?: string; status?: number; statusCode?: number } | null;
  if (!e || typeof e !== 'object') return null;
  let status: number | undefined;
  let type: string | undefined;
  try { status = e.status ?? e.statusCode; type = e.type; } catch { return null; }
  if ((type === 'entity.parse.failed' && status === 400)
    || (err instanceof SyntaxError && status === 400)) {
    return { status: 400, error: 'That request was not valid JSON. Check the body and try again.', code: 'INVALID_JSON' };
  }
  if (type === 'entity.too.large' && status === 413) {
    return { status: 413, error: 'That request body is too large. Send a smaller body and try again.', code: 'BODY_TOO_LARGE' };
  }
  return null;
}
