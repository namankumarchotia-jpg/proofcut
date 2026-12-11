/**
 * Fixed-window rate limiting for expensive/abusable endpoints
 * (provider probes, TTS preview, upload init). In-memory per process —
 * a restart resets windows, which is fine for abuse damping (this is
 * not a billing control; cost caps + job concurrency cap are).
 */
export interface RateLimitRule {
  bucket: string;
  limit: number;
  windowMs: number;
  match: (method: string, path: string) => boolean;
}

export const RATE_LIMIT_RULES: RateLimitRule[] = [
  {
    bucket: 'provider-test',
    limit: 10,
    windowMs: 60_000,
    match: (m, p) => m === 'POST' && (/^\/api\/providers\/[^/]+\/test$/.test(p) || p === '/api/setup/test'),
  },
  {
    bucket: 'tts-preview',
    limit: 20,
    windowMs: 60_000,
    match: (m, p) => m === 'POST' && p === '/api/setup/tts-preview',
  },
  {
    // Creator review capability links: damp token guessing.
    bucket: 'creator-review',
    limit: 30,
    windowMs: 60_000,
    match: (m, p) =>
      (m === 'GET' && /^\/api\/review\/[^/]+\/[^/]+(\/preview)?$/.test(p)) ||
      (m === 'POST' && /^\/api\/creators\/[^/]+\/agency\/clips\/[^/]+\/decision$/.test(p)),
  },
  {
    bucket: 'upload-init',
    limit: 30,
    windowMs: 60_000,
    match: (m, p) => m === 'POST' && /^\/api\/creators\/[^/]+\/media-upload\/init$/.test(p),
  },
];

export class RateLimiter {
  private windows = new Map<string, { windowStart: number; count: number }>();
  private readonly now: () => number;
  private readonly rules: RateLimitRule[];

  constructor(rules: RateLimitRule[] = RATE_LIMIT_RULES, now: () => number = Date.now) {
    this.rules = rules;
    this.now = now;
  }

  /** Returns null when allowed, or retry-after seconds when limited. */
  check(method: string, path: string, clientKey: string): { bucket: string; retryAfterSec: number } | null {
    const rule = this.rules.find((r) => r.match(method.toUpperCase(), path));
    if (!rule) return null;
    const key = `${rule.bucket}:${clientKey}`;
    const t = this.now();
    let w = this.windows.get(key);
    if (!w || t - w.windowStart >= rule.windowMs) {
      w = { windowStart: t, count: 0 };
      this.windows.set(key, w);
      // Opportunistic prune so the map cannot grow without bound.
      if (this.windows.size > 1000) {
        for (const [k, v] of this.windows) if (t - v.windowStart >= rule.windowMs) this.windows.delete(k);
      }
    }
    w.count += 1;
    if (w.count <= rule.limit) return null;
    return { bucket: rule.bucket, retryAfterSec: Math.max(1, Math.ceil((w.windowStart + rule.windowMs - t) / 1000)) };
  }
}
