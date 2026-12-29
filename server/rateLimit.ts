/**
 * Fixed-window rate limiting for expensive/abusable endpoints
 * (provider probes, TTS preview, upload init). In-memory per process —
 * a restart resets windows, which is fine for abuse damping (this is
 * not a billing control; cost caps + job concurrency cap are).
 *
 * Batch 37 owner fix: method/path are normalized (decode, collapse,
 * trailing-slash, case) before rule matching — Express non-strict
 * routing reaches the same handler for /api/setup/test/ and
 * /%61pi/setup/test, which used to go unrated. A corrupt clock yields
 * a finite retry-after (never NaN), and an empty/corrupt client key
 * or path on a rated route fails closed instead of sharing/resetting
 * a window.
 *
 * Batch 77 (batch76 hunt #4):
 * - Clock rollback must not reset a spent window: the limiter clock
 *   is monotonic (effective now = max(now, lastSeen)), so rolling
 *   the wall clock back mints no fresh allowance.
 * - Rotating client keys are bounded: at most RATE_LIMIT_MAX_KEYS
 *   windows are retained, evicting least-recently-used (expired
 *   windows are naturally the oldest) instead of growing without
 *   bound. Client keys are stored only as a SHA-256 hash — raw
 *   phone-shaped/long keys are never retained.
 * - Getter/corrupt rules fail closed in the constructor: a limiter
 *   built from corrupt rules limits everything instead of throwing
 *   or silently dropping the rule that was meant to protect a route.
 */
import { createHash } from 'crypto';
import { normalizeRequestMethod, normalizeRequestPath } from './apiGuard';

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

/** Hard cap on retained client windows (batch76 hunt #4). */
export const RATE_LIMIT_MAX_KEYS = 10_000;

const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u0000-\u001f\u007f]/;
const validRule = (rule: RateLimitRule): boolean =>
  typeof rule.bucket === 'string' &&
  /^[a-z0-9][a-z0-9-]{0,63}$/.test(rule.bucket) &&
  Number.isInteger(rule.limit) && rule.limit >= 1 && rule.limit <= 100_000 &&
  Number.isFinite(rule.windowMs) && rule.windowMs >= 1 && rule.windowMs <= 86_400_000 &&
  typeof rule.match === 'function';

interface WindowEntry { windowStart: number; count: number; windowMs: number }

export class RateLimiter {
  private windows = new Map<string, WindowEntry>();
  private readonly now: () => number;
  private readonly rules: RateLimitRule[];
  private readonly failClosed: boolean;
  /** Monotonic guard: effective time never moves backwards. */
  private lastSeen = 0;

  constructor(rules: RateLimitRule[] = RATE_LIMIT_RULES, now: () => number = Date.now) {
    // Snapshot + validate every rule once. Any corrupt/getter rule,
    // duplicate bucket, empty/oversize rule set, or corrupt clock
    // makes the whole limiter fail closed (limits everything)
    // instead of throwing or dropping protection silently.
    let snapshot: RateLimitRule[] = [];
    let corrupt = typeof now !== 'function';
    try {
      if (!Array.isArray(rules) || rules.length < 1 || rules.length > 64) {
        corrupt = true;
      } else {
        const seen = new Set<string>();
        for (const raw of rules) {
          if (!raw || typeof raw !== 'object') { corrupt = true; break; }
          const rule: RateLimitRule = {
            bucket: raw.bucket,
            limit: raw.limit,
            windowMs: raw.windowMs,
            match: raw.match,
          };
          if (!validRule(rule) || seen.has(rule.bucket)) { corrupt = true; break; }
          seen.add(rule.bucket);
          snapshot.push(rule);
        }
      }
    } catch {
      corrupt = true;
    }
    this.failClosed = corrupt;
    this.rules = corrupt ? [] : snapshot;
    this.now = typeof now === 'function' ? now : Date.now;
  }

  /** Returns null when allowed, or retry-after seconds when limited. */
  check(method: string, path: string, clientKey: string): { bucket: string; retryAfterSec: number } | null {
    try {
      if (this.failClosed) {
        return { bucket: 'corrupt-request', retryAfterSec: 60 };
      }
      const m = normalizeRequestMethod(method);
      const p = normalizeRequestPath(path);
      if (m === null || p === null) {
        // Corrupt method/path cannot be proven unrated — fail closed.
        return { bucket: 'corrupt-request', retryAfterSec: 60 };
      }
      let rule: RateLimitRule | undefined;
      try {
        rule = this.rules.find((r) => r.match(m, p));
      } catch {
        return { bucket: 'corrupt-request', retryAfterSec: 60 };
      }
      if (!rule) return null;
      const key0 = typeof clientKey === 'string' ? clientKey.trim() : '';
      if (!key0 || key0.length > 256 || INVISIBLE.test(key0)) {
        return { bucket: rule.bucket, retryAfterSec: Math.max(1, Math.ceil(rule.windowMs / 1000)) };
      }
      let rawT: number;
      try {
        rawT = this.now();
      } catch {
        rawT = NaN;
      }
      if (!Number.isFinite(rawT) || rawT < 0) {
        // Corrupt clock: limited with a finite retry, never NaN.
        return { bucket: rule.bucket, retryAfterSec: Math.max(1, Math.ceil(rule.windowMs / 1000)) };
      }
      // Monotonic guard: a rolled-back clock cannot reset a spent
      // window or mint a second allowance in an earlier window.
      const t = Math.max(rawT, this.lastSeen);
      this.lastSeen = t;
      // Never retain the raw client key (phone-shaped or long):
      // windows are keyed by a bounded hash only.
      const keyHash = createHash('sha256').update(key0).digest('hex').slice(0, 32);
      const key = `${rule.bucket}:${keyHash}`;
      let w = this.windows.get(key);
      if (w) {
        // LRU refresh so eviction drops the least-recently-used.
        this.windows.delete(key);
        this.windows.set(key, w);
        if (t - w.windowStart >= rule.windowMs) {
          w.windowStart = t;
          w.count = 0;
          w.windowMs = rule.windowMs;
        }
      } else {
        // Bounded map: evict oldest/least-recently-used (expired
        // windows sit at the old end) before inserting a new key.
        while (this.windows.size >= RATE_LIMIT_MAX_KEYS) {
          const oldest = this.windows.keys().next().value;
          if (oldest === undefined) break;
          this.windows.delete(oldest);
        }
        w = { windowStart: t, count: 0, windowMs: rule.windowMs };
        this.windows.set(key, w);
      }
      w.count += 1;
      if (w.count <= rule.limit) return null;
      const retryAfterSec = Math.ceil((w.windowStart + rule.windowMs - t) / 1000);
      return {
        bucket: rule.bucket,
        retryAfterSec: Number.isFinite(retryAfterSec) ? Math.max(1, retryAfterSec) : 60,
      };
    } catch {
      return { bucket: 'corrupt-request', retryAfterSec: 60 };
    }
  }
}
