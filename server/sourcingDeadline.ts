/**
 * Batch 12A — sourcing deadline budget + network-hang circuit breaker.
 *
 * Live defect (14 Dec 2026, batch 11 live re-proof): the run died at
 * JOB_TIMEOUT (600s watchdog, makeReelJobs.DEFAULT_MAX_JOB_MS) inside
 * stage 2A/2B with no draft saved. The premise YouTube clip download
 * hung (egress approval pending on the googlevideo host). Per-call
 * timeouts existed (yt-dlp download 180s, stock download 18s, stock
 * search 10s) but premise/stock sourcing stacks queries x candidates
 * x scenes with NO overall deadline, so one hung network class ate
 * the whole job and critique never ran (critique spend 0).
 *
 * Budget values, and why:
 * - Premise (scene 1) <= 90s total, as a child of the total budget.
 *   The premise rung is one scene's hook footage: searches (<=5 x
 *   10s), up to 3 candidate downloads, trim, frame sampling and at
 *   most 2 vision calls must fit inside it. 90s still lets a slow
 *   but working download finish (per-download cap stays 180s when
 *   budget remains), while a hung googlevideo host costs at most
 *   90s and scene 1 falls to the designed hook card, disclosed.
 * - All scene sourcing <= 240s total (premise + stock + per-scene
 *   YouTube combined, one shared clock). Sourcing starts after
 *   stage 1/2 script work; even if those took ~2 minutes, sourcing
 *   ending by ~360s into the 600s job leaves >3 minutes for voice,
 *   ears, meme cards, render prep and the critique. The critique
 *   budget floor is preserved twice over: sourcing can no longer
 *   starve it by hanging, and geminiPipeline still grants critique
 *   max(stage4Critique 22s, remaining pipeline deadline) — that
 *   floor is unchanged by this module.
 * - Per-scene YouTube rung <= 60s (child of total): one scene's
 *   fallback footage must not consume the remaining scenes' budget
 *   through 3 stacked candidate downloads.
 * - A call is not started with < 1s of budget left; per-call timeout
 *   is always min(existing cap, remaining budget), so no single call
 *   can overrun the deadline it was started under (spawn/fetch
 *   timeouts are hard kills/aborts, not advisory).
 *
 * Circuit breaker: the first DOWNLOAD timeout (a hang — spawn killed
 * by its timeout, or fetch aborted by AbortSignal.timeout) for a
 * host class trips that class for the rest of the run: further
 * downloads/searches of the same class are skipped immediately and
 * disclosed, and sourcing falls through to the next rung (other
 * provider, hook card, text card). Ordinary failures (HTTP error,
 * yt-dlp non-zero exit, verification failure) do NOT trip it — the
 * next candidate may well work, so current fallthrough is kept.
 * Host classes are deliberately narrow (youtube-download/googlevideo
 * is not youtube-search/googleapis; an Openverse image host is its
 * own class) so one hung host never blocks unrelated providers.
 *
 * Disclosure: every trip and every deadline exhaustion records a
 * note on the shared budget; callers drain unconsumed notes into
 * visualFallbackNotes / the rung note, which geminiPipeline copies
 * into generationRepairs. Nothing here weakens a gate: exhausted or
 * tripped sourcing yields NO asset and the existing labelled
 * fallback (hook card / text card) with approval still gated.
 */

export const SOURCING_TOTAL_BUDGET_MS = 240_000;
export const SOURCING_PREMISE_BUDGET_MS = 90_000;
export const SOURCING_PER_SCENE_YOUTUBE_BUDGET_MS = 60_000;
/** Do not start a network/spawn call with less than this left. */
export const SOURCING_MIN_ATTEMPT_MS = 1_000;
/** Absolute ceiling for any sourcing budget (the 600s job watchdog):
 * a larger ask is clamped, never granted as a never-exhausted budget. */
export const SOURCING_MAX_BUDGET_MS = 600_000;

/** Batch 42 owner fix: corrupt budget/min-attempt values fail closed.
 * Non-finite/negative budgetMs becomes 0 (already exhausted, no call
 * starts); finite asks clamp to the ceiling. minAttemptMs defaults
 * to 1s when corrupt and clamps to 1..1000, so NaN/negative values
 * can never disable exhaustion past the deadline. */
function sanitizeBudgetMs(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0
    ? Math.min(v, SOURCING_MAX_BUDGET_MS) : 0;
}
function sanitizeMinAttemptMs(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.max(1, Math.min(SOURCING_MIN_ATTEMPT_MS, v))
    : SOURCING_MIN_ATTEMPT_MS;
}
function sanitizeCapMs(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

/**
 * Batch 79 owner fix (batch78 hunt #4): the budget label and
 * trip() hostClass/reason were echoed into disclosure notes
 * verbatim (guarantee + Bengali-phone text shipped), a forged
 * year-2999 clock set a 2999 deadline, and noteOnce/tripped grew
 * unbounded under rotating keys. Labels/host classes/reasons/
 * notes are now screened (guarantee/clearance/phone in any digit
 * script or spelled out, email) and bounded, sensitive text is
 * replaced with a generic withheld label while the breaker key
 * stays consistent via an internal hash, future-forged clocks
 * fall back to the real clock with a disclosure note (past
 * injected test clocks keep working), and notes/tripped classes
 * refuse new entries beyond their caps instead of growing.
 */
export const SOURCING_MAX_NOTES = 256;
export const SOURCING_MAX_TRIPPED = 256;
const CLOCK_SKEW_MS = 5 * 60_000;
const INVISIBLE79 = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/g;
const DIGIT_BASES79 = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const sensitiveText79 = (t: string): boolean => {
  const folded = t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES79) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
  // Valid IPv4 dotted-quads in transport detail are not phones.
  const scan = folded.replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g,
    (m) => m.split('.').every((o) => Number(o) <= 255) ? '0' : m);
  return /\bguarante\w*|guar[a4]nte\w*/i.test(t)
    || /\bclearance\b|\b(all rights cleared|rights[-\s]cleared|rights-clear|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared)\b/i.test(t)
    || /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i.test(t)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    || (scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
};
/** Bounded, screened disclosure text; sensitive/unreadable -> generic. */
function sanitizeDisclosure79(v: unknown, max: number, generic: string): string {
  if (typeof v !== 'string') return generic;
  const stripped = v.slice(0, 4096).replace(INVISIBLE79, ' ').trim();
  if (!stripped || sensitiveText79(stripped)) return generic;
  return stripped.slice(0, max);
}
const hash79 = (s: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
};
/**
 * Breaker key + display for a host class. Clean classes keep
 * their exact key (isTripped/trip compatibility); sensitive or
 * oversized classes display generically and key by internal
 * hash, so the breaker still trips consistently without echoing.
 */
function tripKey79(hostClass: unknown): { key: string; display: string } | null {
  if (typeof hostClass !== 'string' || !hostClass.trim()) return null;
  const display = sanitizeDisclosure79(hostClass, 120, '');
  if (display && display === hostClass.trim()) return { key: display, display };
  return { key: `withheld:${hash79(hostClass)}`, display: 'withheld host class' };
}
function noteKey79(key: unknown): string | null {
  if (typeof key !== 'string' || !key) return null;
  return key.length <= 200 && !sensitiveText79(key)
    ? key : `k:${hash79(key)}:${key.length}`;
}

/** Host classes whose hangs are tracked separately. */
export const HOST_CLASS_YOUTUBE_DOWNLOAD = 'youtube-download (googlevideo via yt-dlp)';
export const HOST_CLASS_YOUTUBE_SEARCH = 'youtube-search (googleapis.com)';
export const HOST_CLASS_YTDLP_RELEASE = 'yt-dlp release download (github.com)';

interface SharedBudgetState {
  tripped: Map<string, string>;
  notes: string[];
  noteKeys: Set<string>;
  consumedNotes: number;
}

export interface SourcingBudget {
  /** Human label for disclosures, e.g. "premise sourcing". */
  readonly label: string;
  /** Absolute deadline (same clock as now()). */
  readonly deadlineAtMs: number;
  /** Total budget this (child) budget was created with, after parent clamping. */
  readonly budgetMs: number;
  /** Sanitised minimum remaining budget to start a call (1..1000). */
  readonly minAttemptMs: number;
  now(): number;
  remainingMs(): number;
  /** True when too little budget remains to start another call. */
  exhausted(): boolean;
  /** Per-call timeout: min(existing cap, remaining budget), floored at 0. */
  capTimeoutMs(existingCapMs: number): number;
  /**
   * Child budget (e.g. premise inside total): deadline is
   * min(parent deadline, now + budgetMs); breaker state and
   * disclosure notes are shared with the parent, so a hang in the
   * premise rung also stops per-scene downloads of the same class.
   */
  child(budgetMs: number, label: string): SourcingBudget;
  isTripped(hostClass: string): boolean;
  /**
   * Trip the breaker for a host class after a download/search
   * timeout. Returns the disclosure note the first time, null when
   * already tripped (the note is recorded once, never spammed).
   */
  trip(hostClass: string, reason: string): string | null;
  /** Record a disclosure note once per key. Returns it when new. */
  noteOnce(key: string, note: string): string | null;
  /** Record deadline exhaustion for this budget, once. */
  noteExhausted(context: string): string | null;
  /**
   * Disclosure notes recorded since creation that no caller has
   * surfaced yet; consuming marks them surfaced so a parent caller
   * does not repeat a child rung's notes.
   */
  consumeNotes(): string[];
}

function makeBudget(params: {
  label: string;
  deadlineAtMs: number;
  budgetMs: number;
  now: () => number;
  shared: SharedBudgetState;
  minAttemptMs?: number;
  initialNote?: string;
}): SourcingBudget {
  const { shared } = params;
  const label = sanitizeDisclosure79(params.label, 120, 'scene visual sourcing');
  const budgetMs = sanitizeBudgetMs(params.budgetMs);
  const rawNow = params.now;
  // Forged/corrupt clock readings fall back to the real clock:
  // a 2999 reading can no longer push the deadline to 2999, and
  // a mid-run jump forward cannot un-exhaust the budget.
  const now = (): number => {
    try {
      const t = rawNow();
      return typeof t === 'number' && Number.isFinite(t) && t >= 0
        && t <= Date.now() + CLOCK_SKEW_MS ? t : Date.now();
    } catch { return Date.now(); }
  };
  const deadlineAtMs = typeof params.deadlineAtMs === 'number'
    && Number.isFinite(params.deadlineAtMs)
    ? Math.min(params.deadlineAtMs, now() + SOURCING_MAX_BUDGET_MS)
    : now();
  if (params.initialNote && shared.notes.length < SOURCING_MAX_NOTES
    && !shared.noteKeys.has('batch79:initial')) {
    shared.noteKeys.add('batch79:initial');
    shared.notes.push(params.initialNote);
  }
  const minAttemptMs = sanitizeMinAttemptMs(params.minAttemptMs);
  const budget: SourcingBudget = {
    label,
    deadlineAtMs,
    budgetMs,
    minAttemptMs,
    now,
    remainingMs: () =>
      Math.min(SOURCING_MAX_BUDGET_MS, Math.max(0, deadlineAtMs - now())),
    exhausted: () => deadlineAtMs - now() < minAttemptMs,
    capTimeoutMs: (existingCapMs) => {
      const cap = sanitizeCapMs(existingCapMs);
      return cap === 0 ? 0 : Math.max(0, Math.min(cap, deadlineAtMs - now()));
    },
    child: (childBudgetMs, childLabel) => {
      const childDeadline = Math.min(deadlineAtMs, now() + sanitizeBudgetMs(childBudgetMs));
      return makeBudget({
        label: childLabel,
        deadlineAtMs: childDeadline,
        budgetMs: Math.max(0, childDeadline - now()),
        now,
        shared,
        minAttemptMs,
      });
    },
    isTripped: (hostClass) => {
      const t = tripKey79(hostClass);
      return t !== null && shared.tripped.has(t.key);
    },
    trip: (hostClass, reason) => {
      const t = tripKey79(hostClass);
      if (!t || shared.tripped.has(t.key)) return null;
      if (shared.tripped.size >= SOURCING_MAX_TRIPPED) {
        // Bounded registry: refuse new classes (the deadline
        // still caps any repeat hang); disclose once if room.
        budget.noteOnce('batch79:tripped-full',
          'Sourcing circuit breaker registry full — further host classes are ' +
          'not tracked this run; the sourcing deadline still caps repeat hangs, disclosed.');
        return null;
      }
      const safeReason = sanitizeDisclosure79(
        reason, 300, 'timeout (detail withheld)');
      shared.tripped.set(t.key, safeReason);
      const note =
        `Sourcing circuit breaker: ${t.display} timed out (${safeReason}); ` +
        `further ${t.display} downloads/searches are skipped for the rest of this run ` +
        'instead of stacking hangs — affected scenes fall through to the next rung ' +
        '(other provider, designed hook card, or labelled text card), disclosed. ' +
        'Ordinary failures do not trip this breaker; only a hang does.';
      if (shared.notes.length < SOURCING_MAX_NOTES) shared.notes.push(note);
      return note;
    },
    noteOnce: (key, note) => {
      const k = noteKey79(key);
      if (k === null || shared.noteKeys.has(k)) return null;
      if (typeof note !== 'string' || !note.trim()) return null;
      if (shared.noteKeys.size >= SOURCING_MAX_NOTES
        || shared.notes.length >= SOURCING_MAX_NOTES) return null;
      const safeNote = sanitizeDisclosure79(
        note, 1000, 'Sourcing disclosure withheld (sensitive detail).');
      shared.noteKeys.add(k);
      shared.notes.push(safeNote);
      return safeNote;
    },
    noteExhausted: (context) => {
      const safeContext = sanitizeDisclosure79(context, 160, '');
      return budget.noteOnce(
        `exhausted:${label}`,
        `Sourcing deadline: ${label} budget (${Math.round(budgetMs / 1000)}s) exhausted` +
          `${safeContext ? ` ${safeContext}` : ''}; ` +
          'no further candidates were tried and sourcing fell through to the next rung ' +
          '(designed hook card / labelled text card), disclosed. The critique budget floor is preserved.'
      );
    },
    consumeNotes: () => {
      const fresh = shared.notes.slice(shared.consumedNotes);
      shared.consumedNotes = shared.notes.length;
      return fresh;
    },
  };
  return budget;
}

export function createSourcingBudget(params?: {
  budgetMs?: number;
  label?: string;
  /** Injectable clock (tests). Defaults to Date.now. */
  now?: () => number;
  /**
   * Batch 12D: minimum remaining budget to start a call. Default
   * SOURCING_MIN_ATTEMPT_MS (1s); small overall caps (meme cards)
   * scale it down so the cap, not the guard, decides exhaustion.
   */
  minAttemptMs?: number;
}): SourcingBudget {
  const shared: SharedBudgetState =
    { tripped: new Map(), notes: [], noteKeys: new Set(), consumedNotes: 0 };
  try {
    if (params !== undefined && (typeof params !== 'object' || params === null)) {
      throw new Error('unreadable sourcing budget parameters');
    }
    // Read each field once: a throwing getter fails closed below.
    const rawNow = params?.now;
    const rawBudgetMs = params?.budgetMs;
    const rawLabel = params?.label;
    const rawMinAttemptMs = params?.minAttemptMs;
    const now = typeof rawNow === 'function' ? rawNow : Date.now;
    const budgetMs = rawBudgetMs === undefined
      ? SOURCING_TOTAL_BUDGET_MS : sanitizeBudgetMs(rawBudgetMs);
    let start = Date.now();
    let clockForged = false;
    try {
      const t = now();
      if (typeof t === 'number' && Number.isFinite(t) && t >= 0
        && t <= Date.now() + CLOCK_SKEW_MS) {
        start = t;
      } else {
        clockForged = true;
      }
    } catch { clockForged = true; }
    return makeBudget({
      label: rawLabel ?? 'scene visual sourcing',
      deadlineAtMs: start + budgetMs,
      budgetMs,
      now,
      shared,
      minAttemptMs: rawMinAttemptMs,
      initialNote: clockForged
        ? 'Sourcing clock reading was implausible — treated as the real ' +
          'current time instead of the forged reading, disclosed. ' +
          'Licence/approval gates unchanged.'
        : undefined,
    });
  } catch {
    // Unreadable parameters: already-exhausted budget, disclosed —
    // never an unbounded or throwing one.
    return makeBudget({
      label: 'scene visual sourcing',
      deadlineAtMs: Date.now(),
      budgetMs: 0,
      now: Date.now,
      shared,
      initialNote:
        'Sourcing budget parameters were unreadable — treated as already ' +
        'exhausted; sourcing falls through to the next rung, disclosed.',
    });
  }
}

/**
 * Cap helper for call sites where the budget is optional (standalone
 * endpoints keep their existing per-call cap unchanged).
 */
export function capTimeoutMs(
  budget: SourcingBudget | undefined,
  existingCapMs: number
): number {
  // Infinity/NaN/non-positive caps are refused (0 = do not start the
  // call), never passed through as an uncapped call.
  const cap = sanitizeCapMs(existingCapMs);
  if (cap === 0) return 0;
  return budget ? budget.capTimeoutMs(cap) : cap;
}

/**
 * True only for a hang-class failure: AbortSignal.timeout rejects
 * with a TimeoutError DOMException; a manually aborted fetch is an
 * AbortError. HTTP errors, DNS failures and verification failures
 * are ordinary failures and return false.
 */
export function isDownloadTimeoutError(err: unknown): boolean {
  // Real Error only (DOMException from AbortSignal.timeout is an
  // Error in Node): a forged { name: 'TimeoutError' } plain object
  // must never trip the breaker.
  if (!(err instanceof Error)) return false;
  const name = (err as { name?: unknown }).name;
  if (name === 'TimeoutError' || name === 'AbortError') return true;
  const code = (err as { code?: unknown }).code;
  if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT') return true;
  const message = err.message;
  return /timed?\s*out|timeout/i.test(message) && !/HTTP \d/i.test(message);
}

/**
 * Host class for a stock/media URL: known provider CDNs collapse to
 * one class (every Pixabay file hangs or works together); anything
 * else is its own registrable-ish host (last two labels), so one
 * hung Openverse image host does not block other image hosts.
 */
const MULTI_LABEL_SUFFIXES = new Set(['co.uk', 'org.uk', 'ac.uk',
  'com.au', 'net.au', 'co.in', 'com.br', 'co.jp', 'com.sg', 'co.nz',
  'com.mx', 'co.za', 'com.tr', 'co.kr', 'com.tw', 'com.hk']);
/** Exact provider tokens only — substring lookalikes ('notyoutube',
 * 'PixabayEvil') never classify as a known provider. */
const PROVIDER_HOST_CLASSES: Record<string, string> = {
  pixabay: 'pixabay (cdn.pixabay.com)',
  'pixabay video': 'pixabay (cdn.pixabay.com)',
  'pixabay photo': 'pixabay (cdn.pixabay.com)',
  pexels: 'pexels (videos.pexels.com)',
  'pexels video': 'pexels (videos.pexels.com)',
  'pexels photo': 'pexels (videos.pexels.com)',
  youtube: HOST_CLASS_YOUTUBE_DOWNLOAD,
  'youtube video': HOST_CLASS_YOUTUBE_DOWNLOAD,
};
export function hostClassForUrl(rawUrl: string, provider?: string): string {
  const p = typeof provider === 'string'
    ? provider.trim().toLowerCase().replace(/\s+/g, ' ') : '';
  if (p && PROVIDER_HOST_CLASSES[p]) return PROVIDER_HOST_CLASSES[p];
  let host: string;
  try {
    host = new URL(rawUrl).hostname.toLowerCase().replace(/\.$/, '')
      .replace(/^\[(.*)\]$/, '$1');
  } catch {
    return 'unknown host';
  }
  if (!host) return 'unknown host';
  // IP literals are their own class (127.0.0.1, not '0.1'; IPv6 as-is).
  if (host.includes(':')) return host;
  const labels = host.split('.').filter(Boolean);
  if (labels.length === 4 && labels.every((l) => /^\d+$/.test(l))) return host;
  // Dot-boundary suffixes only: evilgooglevideo.com is its own class.
  const dotSuffix = (domain: string) =>
    host === domain || host.endsWith(`.${domain}`);
  if (dotSuffix('googlevideo.com') || dotSuffix('youtube.com')
    || dotSuffix('youtu.be')) {
    return HOST_CLASS_YOUTUBE_DOWNLOAD;
  }
  if (dotSuffix('pixabay.com')) return 'pixabay (cdn.pixabay.com)';
  if (dotSuffix('pexels.com')) return 'pexels (videos.pexels.com)';
  if (labels.length <= 2) return host;
  const last2 = labels.slice(-2).join('.');
  return MULTI_LABEL_SUFFIXES.has(last2)
    ? labels.slice(-3).join('.') : last2;
}

export class SourcingDeadlineError extends Error {
  readonly code = 'SOURCING_DEADLINE_EXCEEDED';
  constructor(label: string) {
    super(`${sanitizeDisclosure79(label, 120, 'sourcing')} exceeded its sourcing deadline budget`);
    this.name = 'SourcingDeadlineError';
  }
}

/**
 * Race a call that has no timeout of its own (vision model caller,
 * injected scorer/sampler) against the remaining budget. The
 * underlying call may keep running in the background — its quota
 * was already counted before the call — but sourcing stops waiting
 * on it at the deadline and falls through disclosed.
 */
export async function raceWithBudget<T>(
  promise: Promise<T>,
  budget: SourcingBudget | undefined,
  label: string
): Promise<T> {
  if (!budget) return promise;
  const remaining = budget.remainingMs();
  // Honour a scaled-down minAttemptMs (small caps scale it so the
  // cap, not the 1s guard, decides exhaustion); corrupt values
  // fall back to the 1s guard, corrupt remaining fails closed.
  const minAttemptMs = sanitizeMinAttemptMs(
    (budget as { minAttemptMs?: unknown }).minAttemptMs);
  if (!Number.isFinite(remaining) || remaining < minAttemptMs) {
    // Avoid an unhandled rejection from the abandoned call.
    promise.catch(() => undefined);
    throw new SourcingDeadlineError(label);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new SourcingDeadlineError(label)), remaining);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
