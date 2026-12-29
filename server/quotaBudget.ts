/**
 * Shared Gemini free-quota budget (batch 6, module D).
 *
 * The binding constraint observed live: ONE shared free allowance of
 * ~20 Gemini calls/day across generation, stock vision, STT ears,
 * critique, and the external technique-sweep / ML-distillation jobs.
 * Before this module each lane self-capped in isolation — stock vision
 * alone allowed itself 10/day (stockVision.DEFAULT_DAILY_CALL_CAP),
 * i.e. half the shared pool — so a vision-heavy morning could starve
 * generation by afternoon with no single place able to say why.
 *
 * This module is the single accounting point:
 * - Lanes: generation, critique (PROTECTED — the reel itself and the
 *   critique that gates it), vision, stt, tts, setup, video_learning,
 *   sweep_ml (CAPPED — quality enhancers / external jobs that must
 *   never starve the reel). Batch 19: TTS voiceover, setup probes /
 *   TTS preview and video learning were the last unbudgeted Gemini
 *   callers on this same pool; they now reserve before every attempt
 *   like every other lane (denial = no call, disclosed; a provider
 *   429 stops the lane — no key-2/model bypass).
 * - Per-lane daily caps sum to totalDaily - reserve. The reserve is
 *   drawable ONLY by protected lanes once their own cap is spent, so a
 *   generation retry late in the day still has somewhere to go.
 * - trySpend is all-or-nothing and counted BEFORE the provider call
 *   (a 429 may still burn quota — same rule stockVision already used).
 * - Every denial carries an honest disclosure string the caller puts
 *   in generation repairs / delivery notes. A lane skipped for budget
 *   must say so; it must never pretend it ran.
 *
 * Persistence mirrors stockVision's cache file: a small JSON ledger
 * under data/cache/, UTC day keys (same convention as costLedger and
 * stockVision), pruned to the last 14 days, corrupt/missing file
 * recreates cleanly. Without a stateFile the budget is in-memory only
 * (tests, one-off scripts) and says so in its snapshot. NOTE: the
 * sweep/ML jobs run outside this server process; their lane here is a
 * reservation in the shared ledger. They only actually draw it down if
 * the external runner records spend against the same state file (see
 * wiring notes) — until then sweep_ml spend recorded here is whatever
 * the parent/coordinator records on their behalf, nothing invented.
 *
 * Batch 20B: Gemini Files API upload/poll/delete (video learning)
 * were the last uncounted provider calls. They are NOT
 * generateContent and do not draw the shared ~20/day pool, so
 * charging them to video_learning (cap 1) or setup (cap 1) would
 * make one analysis impossible and steal generation slots for
 * file management. They get a dedicated sub-ledger in the same
 * file/lock: every upload, poll and delete reserves before the
 * attempt against FILES_API_DAILY_CAP (an internal planning cap,
 * not a provider quota claim), denial = no call disclosed, and a
 * provider 429 stops the Files lane for the rest of the UTC day.
 *
 * This module does NOT call any provider and does not weaken any
 * gate: it only decides whether a call may be attempted today.
 */
import fs from 'fs';
import path from 'path';

export type QuotaLane =
  | 'generation'
  | 'vision'
  | 'stt'
  | 'critique'
  | 'tts'
  | 'setup'
  | 'video_learning'
  | 'sweep_ml';

export const QUOTA_LANES: readonly QuotaLane[] = [
  'generation',
  'critique',
  'vision',
  'stt',
  'tts',
  'setup',
  'video_learning',
  'sweep_ml',
] as const;

/** Protected lanes may draw the reserve; capped lanes may not. */
export const PROTECTED_LANES: readonly QuotaLane[] = ['generation', 'critique'] as const;
export const CAPPED_LANES: readonly QuotaLane[] = [
  'vision',
  'stt',
  'tts',
  'setup',
  'video_learning',
  'sweep_ml',
] as const;

/** Observed shared Gemini free allowance. A planning number, not a guarantee. */
export const DEFAULT_TOTAL_DAILY = 20;
/** Held back for protected lanes only. */
export const DEFAULT_RESERVE = 2;

/**
 * Panel-day vision floor (18 Dec 2026): the runner sets this to the
 * NEXT cell's premise+stock+eyes budget (3 for cell 1, 0 for
 * cell 2). While set, vision spends protect that floor — sourcing
 * spends (trySpend('vision'): premise/stock/hook) additionally
 * leave 1 for this cell's eyes inspection, eyes spends
 * (reserveAttempt('vision'), the eyes chain) leave only the floor.
 * Absent = generic run, no panel protection. Corrupt = sourcing
 * denied disclosed (a runner typo must not silently unprotect
 * eyes); eyes itself still spends with floor 0 rather than going
 * blind on a typo.
 */
export const PANEL_NEXT_CELL_VISION_FLOOR_ENV =
  'PROOFCUT_PANEL_NEXT_CELL_VISION_FLOOR';
export const PANEL_CELL_VISION_CALLS = 3;

export function panelVisionFloorState(
  env: NodeJS.ProcessEnv = process.env
): { active: boolean; floor: number; corrupt: boolean } {
  let raw: string | undefined;
  try { raw = env?.[PANEL_NEXT_CELL_VISION_FLOOR_ENV]; } catch { raw = undefined; }
  if (raw === undefined || raw === '') return { active: false, floor: 0, corrupt: false };
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > PANEL_CELL_VISION_CALLS) {
    return { active: true, floor: 0, corrupt: true };
  }
  return { active: true, floor: n, corrupt: false };
}

/**
 * Default per-lane caps: 6 + 3 + 2 + 2 + 2 + 1 + 1 + 1 = 18 = 20 - 2
 * reserve. Batch 19 reallocation (same pool, no invented quota):
 * funding tts 2 (two voiceovers), setup 1 (one probe/preview call —
 * a full probe click wants up to 4 and now says so when denied) and
 * video_learning 1 came out of generation 7->6, critique 4->3,
 * vision 3->2 and sweep_ml 2->1. That is the honest trade: those
 * calls always drew the shared pool, they were just uncounted, so
 * the old caps promised generation/critique slots TTS/setup/video
 * learning could already have burned. Env caps can rebalance.
 */
export const DEFAULT_LANE_CAPS: Record<QuotaLane, number> = {
  generation: 6,
  critique: 3,
  vision: 2,
  stt: 2,
  tts: 2,
  setup: 1,
  video_learning: 1,
  sweep_ml: 1,
};

const LANE_LABEL: Record<QuotaLane, string> = {
  generation: 'generation',
  critique: 'critique',
  vision: 'stock vision',
  stt: 'STT ears',
  tts: 'Gemini TTS',
  setup: 'setup probe/preview',
  video_learning: 'video learning',
  sweep_ml: 'sweep/ML (external)',
};

/** Batch 37 owner fix: lane/op/clock validation at source. A bogus
 * lane ("constructor" via the prototype chain, NaN spend, NaN clock)
 * is a disclosed denial — never an allowed spend, a poisoned ledger,
 * a leaked native-code label, or a RangeError. */
export function isQuotaLane(lane: unknown): lane is QuotaLane {
  return typeof lane === 'string' && (QUOTA_LANES as readonly string[]).includes(lane);
}

export function quotaLaneLabel(lane: QuotaLane): string {
  return isQuotaLane(lane) ? LANE_LABEL[lane] : 'unknown quota lane';
}

export function isProtectedLane(lane: QuotaLane): boolean {
  return isQuotaLane(lane) && (PROTECTED_LANES as readonly string[]).includes(lane);
}

/** Sane epoch-ms clock: finite, not negative, before year 2100. */
export function isSaneQuotaClock(now: unknown): now is number {
  return typeof now === 'number' && Number.isFinite(now) && now >= 0 && now < 4_102_444_800_000;
}

const INVISIBLE_TEXT = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u0000-\u001f\u007f]/;
// Batch 76 (batch75 hunt #4): protectLabels/fallbacks echoed a
// guarantee + phone verbatim into disclosures. Caller text is
// screened (guarantee/clearance/email/phone in any digit script/
// injection/invisible) and withheld whole when unsafe — the
// disclosure falls back to a generic label, never the forged text.
const QUOTA_DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66,
  0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0,
  0xf20, 0x1040, 0x1090, 0x17e0, 0x1810, 0xff10];
const foldQuotaDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of QUOTA_DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const disclosureTextUnsafe = (v: string): boolean => {
  const folded = foldQuotaDigits(v);
  return INVISIBLE_TEXT.test(v)
    || /\bguarantee[ds]?\b|guar[a4]nteed|all rights cleared|rights cleared/i.test(v)
    || /ignore (all )?(previous|prior|above)|system prompt/i.test(v)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
};
const cleanDisclosureText = (v: unknown, max = 120): string =>
  typeof v === 'string' && v.length <= 1000 && !disclosureTextUnsafe(v)
    ? v.trim().slice(0, max) : '';

/** Files API operations counted on the dedicated sub-ledger. */
export type FilesApiOp = 'upload' | 'poll' | 'delete';

export const FILES_API_OPS: readonly FilesApiOp[] = ['upload', 'poll', 'delete'] as const;

export function isFilesApiOp(op: unknown): op is FilesApiOp {
  return typeof op === 'string' && (FILES_API_OPS as readonly string[]).includes(op);
}

/**
 * Internal daily planning cap for Files API calls (upload + polls
 * + delete). One video analysis costs 1 upload + bounded polls
 * (videoLearning.MAX_FILE_ACTIVE_POLLS) + 1 delete, so 30 funds
 * roughly two worst-case analyses or many fast ones while making
 * a runaway poll loop impossible. NOT a provider quota figure.
 */
export const FILES_API_DAILY_CAP = 30;

export interface QuotaBudgetConfig {
  totalDaily: number;
  reserve: number;
  /** Dedicated Files API sub-ledger cap; absent = FILES_API_DAILY_CAP. */
  filesApiDailyCap?: number;
  /**
   * Partial caps are accepted (pre-batch-19 configs name only the old
   * five lanes): a missing lane normalizes to cap 0 = disabled,
   * disclosed — never silently funded from the pool.
   */
  caps: Partial<Record<QuotaLane, number>>;
}

/** Full caps with missing lanes at 0 (disabled). */
export function normalizeQuotaCaps(
  caps: Partial<Record<QuotaLane, number>>
): Record<QuotaLane, number> {
  const out = {} as Record<QuotaLane, number>;
  const src = caps && typeof caps === 'object' ? caps : {};
  for (const lane of QUOTA_LANES) {
    // Batch 76: a throwing cap getter disables the lane, disclosed
    // by validateQuotaConfig — never throws out of the factory.
    let v: unknown;
    try { v = src[lane]; } catch { v = undefined; }
    // Corrupt cap (NaN/fraction/negative) disables the lane, disclosed
    // by validateQuotaConfig — never a NaN cap that spends freely.
    out[lane] = typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0;
  }
  return out;
}

export const DEFAULT_QUOTA_CONFIG: QuotaBudgetConfig = {
  totalDaily: DEFAULT_TOTAL_DAILY,
  reserve: DEFAULT_RESERVE,
  caps: { ...DEFAULT_LANE_CAPS },
  filesApiDailyCap: FILES_API_DAILY_CAP,
};

/**
 * Validates a config. Returns human-readable problems ([] = valid).
 * Rules: every cap a non-negative integer, reserve >= 0, and
 * sum(caps) + reserve <= totalDaily — the arithmetic that makes the
 * budget a budget. A cap of 0 disables a lane (honest, disclosed).
 */
export function validateQuotaConfig(config: QuotaBudgetConfig): string[] {
  // Batch 76: forged config values are never echoed (a guarantee-
  // phone cap rode out in the throw), caps are bounded, and a
  // throwing getter is a problem list, not a throw.
  try {
    const problems: string[] = [];
    if (!config || typeof config !== 'object' || !config.caps || typeof config.caps !== 'object') {
      return ['quota config must be an object with a caps record'];
    }
    const totalDaily = config.totalDaily;
    const reserve = config.reserve;
    const filesApiDailyCap = config.filesApiDailyCap;
    if (!Number.isInteger(totalDaily) || totalDaily <= 0 || totalDaily > 10_000) {
      problems.push('totalDaily must be a positive integer (<=10000)');
    }
    if (!Number.isInteger(reserve) || reserve < 0 || reserve > 10_000) {
      problems.push('reserve must be a non-negative integer (<=10000)');
    }
    let sum = 0;
    for (const lane of QUOTA_LANES) {
      const cap = config.caps[lane] ?? 0;
      if (!Number.isInteger(cap) || cap < 0 || cap > 10_000) {
        problems.push(`${lane} cap must be a non-negative integer (<=10000)`);
      } else {
        sum += cap;
      }
    }
    if (
      filesApiDailyCap !== undefined &&
      (!Number.isInteger(filesApiDailyCap) || filesApiDailyCap < 0 || filesApiDailyCap > 10_000)
    ) {
      problems.push('filesApiDailyCap must be a non-negative integer (<=10000)');
    }
    if (problems.length === 0 && sum + reserve > totalDaily) {
      problems.push(
        `lane caps sum to ${sum} + reserve ${reserve} = ${sum + reserve}, ` +
          `over the ${totalDaily}/day shared total`
      );
    }
    return problems;
  } catch {
    return ['quota config is corrupt/unreadable'];
  }
}

/**
 * Env overrides: PROOFCUT_QUOTA_TOTAL_DAILY, PROOFCUT_QUOTA_RESERVE,
 * PROOFCUT_QUOTA_<LANE>_CAP (e.g. PROOFCUT_QUOTA_VIDEO_LEARNING_CAP,
 * PROOFCUT_QUOTA_VISION_CAP=0 disables
 * vision). Any invalid combination falls back to the defaults whole —
 * a half-applied budget that sums over the pool is worse than none.
 */
export function quotaConfigFromEnv(env: NodeJS.ProcessEnv = process.env): QuotaBudgetConfig {
  const read = (key: string): number | undefined => {
    let raw: string | undefined;
    try { raw = env[key]; } catch { return undefined; }
    if (raw === undefined || raw.trim() === '') return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.floor(n) : undefined;
  };
  const caps = { ...DEFAULT_LANE_CAPS };
  for (const lane of QUOTA_LANES) {
    const v = read(`PROOFCUT_QUOTA_${lane.toUpperCase()}_CAP`);
    if (v !== undefined) caps[lane] = v;
  }
  const config: QuotaBudgetConfig = {
    totalDaily: read('PROOFCUT_QUOTA_TOTAL_DAILY') ?? DEFAULT_TOTAL_DAILY,
    reserve: read('PROOFCUT_QUOTA_RESERVE') ?? DEFAULT_RESERVE,
    caps,
    filesApiDailyCap: read('PROOFCUT_QUOTA_FILES_API_CAP') ?? FILES_API_DAILY_CAP,
  };
  return validateQuotaConfig(config).length === 0 ? config : { ...DEFAULT_QUOTA_CONFIG, caps: { ...DEFAULT_LANE_CAPS } };
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

export interface QuotaBudgetState {
  version: 1;
  /** UTC day key YYYY-MM-DD -> lane -> calls counted (before the call). */
  usage: Record<string, Partial<Record<QuotaLane, number>>>;
  /** UTC day key -> reserve calls drawn by protected lanes. */
  reserveUsage: Record<string, number>;
  /**
   * Batch 20B Files API sub-ledger: UTC day -> calls counted
   * before the attempt + whether a 429 stopped the lane that day.
   * Absent on ledgers written before batch 20 (reads as zero).
   */
  filesApi?: Record<string, { calls: number; stopped?: boolean }>;
}

export function emptyQuotaState(): QuotaBudgetState {
  return { version: 1, usage: {}, reserveUsage: {}, filesApi: {} };
}

export function quotaDayKey(now: number): string {
  // Corrupt clock reads 'unmeasured', never a RangeError; spend paths
  // validate the clock first and deny disclosed (batch 37).
  if (!isSaneQuotaClock(now)) return 'unmeasured';
  return new Date(now).toISOString().slice(0, 10);
}

const isRealDayKey = (day: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const t = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === day;
};

function sanitizeState(raw: unknown): QuotaBudgetState {
  const state = emptyQuotaState();
  if (!raw || typeof raw !== 'object') return state;
  const r = raw as Partial<QuotaBudgetState>;
  if (r.usage && typeof r.usage === 'object' && !Array.isArray(r.usage)) {
    for (const [day, lanes] of Object.entries(r.usage)) {
      if (!isRealDayKey(day) || !lanes || typeof lanes !== 'object' || Array.isArray(lanes)) continue;
      const clean: Partial<Record<QuotaLane, number>> = {};
      for (const lane of QUOTA_LANES) {
        const v = (lanes as Record<string, unknown>)[lane];
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) clean[lane] = Math.min(100_000, Math.floor(v));
      }
      state.usage[day] = clean;
    }
  }
  if (r.filesApi && typeof r.filesApi === 'object' && !Array.isArray(r.filesApi)) {
    for (const [day, v] of Object.entries(r.filesApi)) {
      if (!isRealDayKey(day) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
      const calls = (v as { calls?: unknown }).calls;
      state.filesApi![day] = {
        calls:
          typeof calls === 'number' && Number.isFinite(calls) && calls > 0
            ? Math.min(100_000, Math.floor(calls))
            : 0,
        ...((v as { stopped?: unknown }).stopped === true ? { stopped: true } : {}),
      };
    }
  }
  if (r.reserveUsage && typeof r.reserveUsage === 'object' && !Array.isArray(r.reserveUsage)) {
    for (const [day, v] of Object.entries(r.reserveUsage)) {
      if (isRealDayKey(day) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        state.reserveUsage[day] = Math.min(100_000, Math.floor(v));
      }
    }
  }
  return state;
}

function pruneState(state: QuotaBudgetState, keepDays = 14): void {
  state.filesApi = state.filesApi ?? {};
  for (const record of [state.usage, state.reserveUsage, state.filesApi]) {
    const days = Object.keys(record).sort();
    for (const day of days.slice(0, Math.max(0, days.length - keepDays))) {
      delete record[day];
    }
  }
}

/* ------------------------------------------------------------------ */
/* Snapshot + spend                                                    */
/* ------------------------------------------------------------------ */

export interface QuotaLaneSnapshot {
  lane: QuotaLane;
  label: string;
  protected: boolean;
  cap: number;
  spentToday: number;
  /** Calls left in the lane's own cap (reserve not included). */
  remainingInCap: number;
  /** Own remaining + reserve the lane may draw (protected only). */
  remainingSpendable: number;
}

export interface QuotaSnapshot {
  day: string;
  totalDaily: number;
  reserve: number;
  reserveSpentToday: number;
  reserveRemaining: number;
  totalSpentToday: number;
  totalRemaining: number;
  lanes: Record<QuotaLane, QuotaLaneSnapshot>;
  /** Batch 20B dedicated Files API sub-ledger (not the shared pool). */
  filesApi: { cap: number; spentToday: number; remaining: number; stopped: boolean };
  /** False when in-memory only or the last persist failed. */
  persisted: boolean;
  disclosure: string;
}

export interface FilesApiReserveResult {
  allowed: boolean;
  op: FilesApiOp;
  spentToday: number;
  cap: number;
  remaining: number;
  stopped: boolean;
  disclosure: string;
}

export interface QuotaSpendResult {
  allowed: boolean;
  lane: QuotaLane;
  requested: number;
  /** How many of the spend came out of the reserve (protected lanes). */
  fromReserve: number;
  spentToday: number;
  cap: number;
  remainingSpendable: number;
  reserveRemaining: number;
  /** Honest one-liner for repairs/delivery notes, allowed or denied. */
  disclosure: string;
}

export interface QuotaSpendOptions {
  /**
   * Batch 18: spend only inside the lane's own cap, never the
   * protected reserve — even for protected lanes. Repair calls use
   * this so a stance/first-second/originality attempt can never draw
   * the reserve held for script/critique, however the chain retries.
   */
  capOnly?: boolean;
  /**
   * Batch 19 repair priority: refuse the spend if it would leave
   * fewer than this many slots inside the lane cap. The repair
   * allocator grants ONE logical slot per repair, but the provider
   * chain behind it can attempt several Gemini calls (transient /
   * auth key-2 / second model) — before this, those extra attempts
   * reserved cap-only with no floor and could eat the protected
   * stance/first-second reserves the allocator exists to hold
   * (stance > first-second > originality, batch 13 policy). The
   * caller passes a live count of higher-priority reserve still
   * held; denial = no call, disclosed, non-Gemini seats may answer.
   */
  protectRemaining?: number | (() => number);
  /** Who the protected floor is held for (disclosure). */
  protectLabel?: string;
}

/** Batch 84: reservations are owner-issued only. Closures minted
 * by a QuotaBudget.reserveAttempt are branded in this registry;
 * a caller-forged `() => ({allowed:true})` is not in it, so
 * multiLlm can refuse it instead of bypassing Gemini quota. */
const OWNER_ISSUED_RESERVATIONS = new WeakSet<object>();
export function isOwnerIssuedReserveAttempt(fn: unknown): boolean {
  return typeof fn === 'function' && OWNER_ISSUED_RESERVATIONS.has(fn);
}

/** Reservation for ONE provider attempt, counted before the call. */
export type QuotaReserveAttempt = (attempt: number) => {
  allowed: boolean;
  disclosure: string;
  lane?: QuotaLane;
};

export interface QuotaBudget {
  readonly config: QuotaBudgetConfig;
  snapshot(now?: number): QuotaSnapshot;
  remaining(lane: QuotaLane, now?: number): number;
  /** Count-before-call spend. All-or-nothing for n > 1. */
  trySpend(lane: QuotaLane, n?: number, now?: number, opts?: QuotaSpendOptions): QuotaSpendResult;
  /** Closure reserving one attempt on a lane (ears-lane pattern). */
  reserveAttempt(lane: QuotaLane, opts?: QuotaSpendOptions): QuotaReserveAttempt;
  /** Disclosure for a lane skipped because trySpend denied it. */
  skipDisclosure(lane: QuotaLane, fallbackDescription: string, now?: number): string;
  /**
   * Batch 20B: reserve ONE Files API call (upload/poll/delete)
   * before the attempt, counted on the dedicated sub-ledger.
   * Denial (cap spent, lane stopped by an earlier 429, or ledger
   * lock timeout) = the caller makes no provider call, disclosed.
   */
  reserveFilesApiCall(op: FilesApiOp, now?: number): FilesApiReserveResult;
  /** Record a provider 429: stops the Files lane for the UTC day. */
  noteFilesApiRateLimited(now?: number): { disclosure: string };
}

const DEFAULT_STATE_FILE = path.resolve(process.cwd(), 'data', 'cache', 'quota_budget.json');

export function createQuotaBudget(opts?: {
  config?: QuotaBudgetConfig;
  /** JSON ledger path; omit for in-memory only. Pass null explicitly for in-memory. */
  stateFile?: string | null;
  /** Injectable clock for tests. */
  now?: () => number;
  /** Cross-process ledger lock: max wait before a spend is denied. */
  lockTimeoutMs?: number;
  /** Lock older than this is stale (holder died) and may be stolen. */
  lockStaleMs?: number;
}): QuotaBudget {
  // Batch 76: snapshot factory opts once; throwing getters are a
  // generic invalid-config throw, never a raw getter throw/echo.
  let optConfig: QuotaBudgetConfig | undefined;
  let optStateFile: string | null | undefined;
  let optNow: (() => number) | undefined;
  let optLockTimeout: number | undefined;
  let optLockStale: number | undefined;
  try {
    optConfig = opts?.config;
    optStateFile = opts?.stateFile;
    optNow = opts?.now;
    optLockTimeout = opts?.lockTimeoutMs;
    optLockStale = opts?.lockStaleMs;
  } catch {
    throw new Error('Invalid quota budget config: options are corrupt/unreadable');
  }
  const rawConfig = optConfig ?? quotaConfigFromEnv();
  const problems = validateQuotaConfig(rawConfig);
  if (problems.length > 0) {
    throw new Error(`Invalid quota budget config: ${problems.join('; ')}`);
  }
  let config: QuotaBudgetConfig;
  try {
    config = {
      totalDaily: rawConfig.totalDaily,
      reserve: rawConfig.reserve,
      filesApiDailyCap: rawConfig.filesApiDailyCap,
      caps: normalizeQuotaCaps(rawConfig.caps),
    };
  } catch {
    throw new Error('Invalid quota budget config: config is corrupt/unreadable');
  }
  const caps = config.caps as Record<QuotaLane, number>;
  // Empty/non-string stateFile = in-memory only, disclosed as such;
  // never a persisted flag over a path that cannot be written.
  const stateFile =
    optStateFile === undefined
      ? DEFAULT_STATE_FILE
      : typeof optStateFile === 'string' && optStateFile.trim()
        ? optStateFile
        : null;
  const rawClock = typeof optNow === 'function' ? optNow : Date.now;
  const clock = (): number => {
    try {
      return rawClock();
    } catch {
      return NaN; // corrupt clock: spend paths deny disclosed
    }
  };
  /**
   * Batch 76 (batch75 hunt #4): an explicit per-call clock must be
   * near the budget's reference clock (real time in production;
   * the injected clock is the trusted test seam). trySpend at a
   * 2099, 2020 or tomorrow clock minted a fresh day's allowance
   * after today was exhausted. Far clocks read unmeasured/denied.
   */
  const QUOTA_CLOCK_SKEW_MS = 5 * 60_000;
  const isNearReferenceClock = (now: unknown): now is number => {
    if (!isSaneQuotaClock(now)) return false;
    const ref = clock();
    return isSaneQuotaClock(ref)
      && Math.abs(now - ref) <= QUOTA_CLOCK_SKEW_MS;
  };

  let state = emptyQuotaState();
  let persisted = stateFile !== null;
  let lastKnownRaw: string | null = null;
  const loadState = (): void => {
    if (!stateFile) return;
    try {
      const raw = fs.readFileSync(stateFile, 'utf8');
      // Unchanged file: keep in-memory state (it may hold spends whose
      // persist failed — reloading would silently refund them).
      if (raw === lastKnownRaw) return;
      lastKnownRaw = raw;
      state = sanitizeState(JSON.parse(raw));
    } catch {
      if (lastKnownRaw === null) {
        /* missing/corrupt ledger recreates cleanly; today's spend starts at 0, disclosed via snapshot */
        state = emptyQuotaState();
      }
      // A file that vanished/corrupted mid-run does not refund spends
      // already counted in memory.
    }
  };
  loadState();
  // Batch 18: the sweep/ML jobs and any second server process write
  // the same ledger file. Reading it once at construction meant this
  // process enforced against a stale snapshot and could borrow quota
  // another process had already spent (and its next persist would
  // overwrite theirs). Reload before every snapshot/spend decision.
  // (Still not a cross-process lock: two processes reserving in the
  // same instant can both pass — disclosed in the batch report.)

  const persist = (): void => {
    if (!stateFile) return;
    try {
      pruneState(state);
      fs.mkdirSync(path.dirname(stateFile), { recursive: true });
      const raw = JSON.stringify(state);
      // Batch 19: atomic replace (temp + rename) so a concurrent
      // reader in another process never sees a torn ledger.
      const tmp = `${stateFile}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 10)}`;
      fs.writeFileSync(tmp, raw);
      fs.renameSync(tmp, stateFile);
      lastKnownRaw = raw;
      persisted = true;
    } catch {
      persisted = false; // budget still enforced in-memory; snapshot says so
    }
  };

  /* -------------------------------------------------------------- */
  /* Cross-process ledger lock (batch 19)                            */
  /*                                                                 */
  /* trySpend is a read-modify-write on a shared file: the server,  */
  /* a second server, and the external sweep/ML runners can all     */
  /* reserve in the same instant. Reload-before-decide (batch 18)   */
  /* narrowed the race but two processes could still both pass and */
  /* the second persist overwrote the first spend (lost count =    */
  /* invented quota). The lock is an atomic mkdir beside the       */
  /* ledger (no deps): exactly one holder; the owner token is      */
  /* checked on release so a stolen lock is never released by its  */
  /* previous holder. A lock older than lockStaleMs is presumed    */
  /* abandoned (holder died mid-spend; the critical section is a   */
  /* few ms of file IO) and stolen via atomic rename — exactly one */
  /* stealer wins the rename. Wait is bounded and synchronous      */
  /* (trySpend is sync by design): on timeout the spend is DENIED, */
  /* disclosed, and no provider call is made — fail closed, never  */
  /* spend uncounted. In-memory budgets need no lock.              */
  /* -------------------------------------------------------------- */
  const lockTimeoutMs =
    typeof optLockTimeout === 'number' && Number.isFinite(optLockTimeout)
      ? Math.min(60_000, Math.max(0, optLockTimeout))
      : 5_000;
  const lockStaleMs =
    typeof optLockStale === 'number' && Number.isFinite(optLockStale)
      ? Math.min(300_000, Math.max(50, optLockStale))
      : 5_000;
  const sleepSync = (ms: number): void => {
    try {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    } catch {
      const until = Date.now() + ms;
      while (Date.now() < until) {
        /* busy-wait fallback; waits are bounded by lockTimeoutMs */
      }
    }
  };
  /** Returns a release fn, or null when the lock could not be taken. */
  const acquireLedgerLock = (): (() => void) | null => {
    if (!stateFile) return () => {};
    const lockDir = `${stateFile}.lock`;
    const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const deadline = Date.now() + lockTimeoutMs;
    for (;;) {
      try {
        fs.mkdirSync(path.dirname(stateFile), { recursive: true });
        fs.mkdirSync(lockDir); // atomic: throws EEXIST when held
        try {
          fs.writeFileSync(path.join(lockDir, 'owner'), token);
        } catch {
          /* owner file is best-effort; mtime still bounds staleness */
        }
        return () => {
          try {
            const owner = fs.readFileSync(path.join(lockDir, 'owner'), 'utf8');
            if (owner !== token) return; // stolen: not ours to release
          } catch {
            return;
          }
          fs.rmSync(lockDir, { recursive: true, force: true });
        };
      } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code !== 'EEXIST') return null;
      }
      // Held by someone else: steal only when stale.
      try {
        const ageMs = Date.now() - fs.statSync(lockDir).mtimeMs;
        if (ageMs > lockStaleMs) {
          const trash = `${lockDir}.stale-${token}`;
          fs.renameSync(lockDir, trash); // atomic: one stealer wins
          fs.rmSync(trash, { recursive: true, force: true });
          continue;
        }
      } catch {
        continue; // vanished between checks; retry mkdir
      }
      if (Date.now() >= deadline) return null;
      sleepSync(Math.min(10, Math.max(1, deadline - Date.now())));
    }
  };

  const laneSnapshot = (lane: QuotaLane, day: string, reserveRemaining: number): QuotaLaneSnapshot => {
    const cap = caps[lane];
    const spentToday = state.usage[day]?.[lane] ?? 0;
    const remainingInCap = Math.max(0, cap - spentToday);
    return {
      lane,
      label: LANE_LABEL[lane],
      protected: isProtectedLane(lane),
      cap,
      spentToday,
      remainingInCap,
      remainingSpendable: remainingInCap + (isProtectedLane(lane) ? reserveRemaining : 0),
    };
  };

  const snapshot = (now: number = clock()): QuotaSnapshot => {
    loadState();
    if (!isNearReferenceClock(now)) {
      // Corrupt clock: counts unmeasured, nothing spendable, disclosed.
      // Zeros here are NOT a fresh allowance — remaining is forced 0.
      const lanes = Object.fromEntries(
        QUOTA_LANES.map((lane) => [
          lane,
          {
            lane, label: LANE_LABEL[lane], protected: isProtectedLane(lane),
            cap: caps[lane], spentToday: 0, remainingInCap: 0, remainingSpendable: 0,
          },
        ])
      ) as Record<QuotaLane, QuotaLaneSnapshot>;
      const filesCap = config.filesApiDailyCap ?? FILES_API_DAILY_CAP;
      return {
        day: 'unmeasured', totalDaily: config.totalDaily, reserve: config.reserve,
        reserveSpentToday: 0, reserveRemaining: 0, totalSpentToday: 0, totalRemaining: 0,
        lanes, filesApi: { cap: filesCap, spentToday: 0, remaining: 0, stopped: true },
        persisted,
        disclosure:
          'Gemini quota budget unmeasured: corrupt or far-from-real-time clock — spend denied disclosed, ' +
          'no provider call may be counted against an unknown day.',
      };
    }
    const day = quotaDayKey(now);
    const reserveSpentToday = state.reserveUsage[day] ?? 0;
    const reserveRemaining = Math.max(0, config.reserve - reserveSpentToday);
    const lanes = Object.fromEntries(
      QUOTA_LANES.map((lane) => [lane, laneSnapshot(lane, day, reserveRemaining)])
    ) as Record<QuotaLane, QuotaLaneSnapshot>;
    const totalSpentToday = QUOTA_LANES.reduce((sum, lane) => sum + lanes[lane].spentToday, 0);
    const filesCap = config.filesApiDailyCap ?? FILES_API_DAILY_CAP;
    const filesToday = state.filesApi?.[day];
    const filesApi = {
      cap: filesCap,
      spentToday: filesToday?.calls ?? 0,
      remaining: Math.max(0, filesCap - (filesToday?.calls ?? 0)),
      stopped: filesToday?.stopped === true,
    };
    const laneBits = QUOTA_LANES.map(
      (lane) => `${LANE_LABEL[lane]} ${lanes[lane].spentToday}/${lanes[lane].cap}`
    ).join(', ');
    return {
      day,
      totalDaily: config.totalDaily,
      reserve: config.reserve,
      reserveSpentToday,
      reserveRemaining,
      totalSpentToday,
      totalRemaining: Math.max(0, config.totalDaily - totalSpentToday),
      lanes,
      filesApi,
      persisted,
      disclosure:
        `Gemini quota budget ${day} (UTC): ${totalSpentToday}/${config.totalDaily} shared calls counted ` +
        `(${laneBits}; reserve ${reserveSpentToday}/${config.reserve} drawn, protected lanes only; ` +
        `Files API ${filesApi.spentToday}/${filesApi.cap} dedicated sub-ledger${filesApi.stopped ? ', stopped by 429 today' : ''})` +
        `${persisted ? '' : '; ledger in-memory only, counts reset on restart'}.`,
    };
  };

  const trySpendLocked = (lane: QuotaLane, n = 1, now: number = clock(), opts?: QuotaSpendOptions, visionRole: 'sourcing' | 'eyes' = 'sourcing'): QuotaSpendResult => {
    const requested = n; // validated positive integer by trySpend (batch 37)
    const day = quotaDayKey(now);
    const before = snapshot(now);
    const laneBefore = before.lanes[lane];
    const totalRoom = before.totalRemaining;

    const deny = (reason: string): QuotaSpendResult => ({
      allowed: false,
      lane,
      requested,
      fromReserve: 0,
      spentToday: laneBefore.spentToday,
      cap: laneBefore.cap,
      remainingSpendable: opts?.capOnly ? laneBefore.remainingInCap : laneBefore.remainingSpendable,
      reserveRemaining: before.reserveRemaining,
      disclosure:
        `${LANE_LABEL[lane]} skipped for quota budget: ${reason} ` +
        `(shared Gemini free quota ~${config.totalDaily}/day; generation+critique protected, ` +
        `vision/STT/TTS/setup/video-learning/sweep-ML capped, reserve ${config.reserve} for protected lanes only).`,
    });

    const capOnly = opts?.capOnly === true;
    // Batch 18: cap 0 disables the lane outright — including
    // protected lanes, which previously drew the reserve anyway, so
    // PROOFCUT_QUOTA_GENERATION_CAP=0 could not actually stop
    // generation spend. The reserve is for a spent cap, not a
    // disabled lane.
    if (laneBefore.cap === 0) {
      return deny(`${LANE_LABEL[lane]} lane disabled (daily cap 0)`);
    }
    const spendable = capOnly ? laneBefore.remainingInCap : laneBefore.remainingSpendable;
    if (requested > spendable) {
      return deny(
        `${LANE_LABEL[lane]} lane ${laneBefore.spentToday}/${laneBefore.cap} used today` +
          (capOnly
            ? '; cap-only spend — the protected reserve is never drawn for this call'
            : isProtectedLane(lane)
              ? ` and reserve ${before.reserveSpentToday}/${config.reserve} drawn`
              : '; capped lanes cannot draw the reserve')
      );
    }
    if (requested > totalRoom) {
      return deny(`shared pool ${before.totalSpentToday}/${config.totalDaily} used today`);
    }
    // Batch 19 repair priority floor: extra chain attempts behind a
    // granted repair slot must not eat higher-priority reserve.
    let protect = 0;
    if (opts?.protectRemaining !== undefined) {
      let rawProtect: unknown;
      try {
        rawProtect =
          typeof opts.protectRemaining === 'function'
            ? opts.protectRemaining()
            : opts.protectRemaining;
      } catch {
        rawProtect = NaN;
      }
      // Corrupt floor (NaN/negative/fraction) must not silently drop
      // the repair-priority protection — deny disclosed.
      if (typeof rawProtect !== 'number' || !Number.isInteger(rawProtect) || rawProtect < 0) {
        return deny('protected-reserve floor is corrupt (unmeasured) — spend denied rather than eating protected repair slots');
      }
      protect = rawProtect;
    }
    if (protect > 0 && laneBefore.remainingInCap - requested < protect) {
      return deny(
        `${LANE_LABEL[lane]} lane has ${laneBefore.remainingInCap} slot(s) left in cap and ${protect} is protected reserve for ` +
          `${cleanDisclosureText(opts?.protectLabel) || 'higher-priority repair'} (stance > first-second > originality); ` +
          'this attempt makes no provider call so the protected repair keeps its slot'
      );
    }

    // Panel-day vision floor (18 Dec): premise/stock sourcing must
    // leave this cell's eyes slot + the next cell's whole
    // premise+stock+eyes budget; eyes must leave the next cell's.
    // Without this, premise's second candidate or an extra stock
    // scene eats eyes (blind cell) or cell 1 eats cell 2.
    if (lane === 'vision') {
      const panelFloor = panelVisionFloorState();
      if (panelFloor.active && panelFloor.corrupt && visionRole === 'sourcing') {
        return deny(
          'panel vision floor env is corrupt (unmeasured) — sourcing vision denied ' +
          'rather than risk eating the protected eyes/next-cell slots; no provider call made'
        );
      }
      const panelProtect = panelFloor.active
        ? panelFloor.floor + (visionRole === 'sourcing' ? 1 : 0)
        : 0;
      if (panelProtect > 0 && laneBefore.remainingInCap - requested < panelProtect) {
        return deny(
          `vision lane has ${laneBefore.remainingInCap} slot(s) left in cap and ${panelProtect} is protected ` +
          (visionRole === 'sourcing'
            ? `for this cell's eyes inspection (1) plus the next panel cell's premise+stock+eyes (${panelFloor.floor})`
            : `for the next panel cell's premise+stock+eyes (${panelFloor.floor})`) +
          '; this attempt makes no provider call so the protected vision keeps its slot'
        );
      }
    }

    const fromReserve = capOnly ? 0 : Math.max(0, requested - laneBefore.remainingInCap);
    state.usage[day] = state.usage[day] ?? {};
    state.usage[day][lane] = laneBefore.spentToday + requested;
    if (fromReserve > 0) {
      state.reserveUsage[day] = (state.reserveUsage[day] ?? 0) + fromReserve;
    }
    persist();
    const after = snapshot(now);
    return {
      allowed: true,
      lane,
      requested,
      fromReserve,
      spentToday: after.lanes[lane].spentToday,
      cap: laneBefore.cap,
      remainingSpendable: after.lanes[lane].remainingSpendable,
      reserveRemaining: after.reserveRemaining,
      disclosure:
        `Gemini quota: ${LANE_LABEL[lane]} call counted (${after.lanes[lane].spentToday}/${laneBefore.cap} lane` +
        `${fromReserve > 0 ? `, ${fromReserve} from reserve` : ''}; ` +
        `shared ${after.totalSpentToday}/${config.totalDaily} today).`,
    };
  };

  // Batch 19: the whole read-modify-write runs under the ledger lock
  // so concurrent processes cannot lose each other's counts. Lock
  // timeout = denied spend (fail closed, disclosed, no call made).
  const trySpendInternal = (
    lane: QuotaLane,
    n = 1,
    now: number = clock(),
    opts?: QuotaSpendOptions,
    visionRole: 'sourcing' | 'eyes' = 'sourcing'
  ): QuotaSpendResult => {
    // Batch 37 owner fix: validate BEFORE lock/persist. NaN spend
    // used to be allowed and poison the ledger (spentToday NaN,
    // persisted null); "constructor" spent via the prototype label;
    // -5/0.5 silently became 1; NaN clock threw RangeError. All are
    // disclosed denials now — no count written, no provider call.
    const invalid = (reason: string): QuotaSpendResult => {
      const snap = isNearReferenceClock(now) ? snapshot(now) : null;
      const l = snap && isQuotaLane(lane) ? snap.lanes[lane] : null;
      return {
        allowed: false,
        lane,
        // Batch 76: a forged spend count is never echoed back.
        requested: typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 100 ? n : 0,
        fromReserve: 0,
        spentToday: l?.spentToday ?? 0,
        cap: l?.cap ?? 0,
        remainingSpendable: 0,
        reserveRemaining: snap?.reserveRemaining ?? 0,
        disclosure:
          `${quotaLaneLabel(lane)} skipped for quota budget: ${reason} — ` +
          'spend denied disclosed, no provider call made, ledger untouched.',
      };
    };
    if (!isQuotaLane(lane)) return invalid('unknown quota lane (unmeasured)');
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 100) {
      return invalid('spend count is not a positive integer within bounds (unmeasured)');
    }
    if (!isNearReferenceClock(now)) return invalid('corrupt or far-from-real-time clock (unmeasured day)');
    // Batch 76: snapshot spend opts once; throwing getters deny
    // disclosed instead of throwing out of trySpend.
    let spendOpts: QuotaSpendOptions | undefined;
    try {
      spendOpts = opts === undefined ? undefined : {
        capOnly: opts.capOnly,
        protectRemaining: opts.protectRemaining,
        protectLabel: opts.protectLabel,
      };
    } catch {
      return invalid('spend options are corrupt/unreadable (unmeasured)');
    }
    if (spendOpts !== undefined
      && ((spendOpts.capOnly !== undefined && typeof spendOpts.capOnly !== 'boolean')
        || (spendOpts.protectLabel !== undefined
          && typeof spendOpts.protectLabel !== 'string'))) {
      return invalid('spend options are corrupt (unmeasured)');
    }
    const release = acquireLedgerLock();
    if (!release) {
      const snap = snapshot(now);
      const l = snap.lanes[lane];
      return {
        allowed: false,
        lane,
        requested: n,
        fromReserve: 0,
        spentToday: l.spentToday,
        cap: l.cap,
        remainingSpendable: spendOpts?.capOnly ? l.remainingInCap : l.remainingSpendable,
        reserveRemaining: snap.reserveRemaining,
        disclosure:
          `${quotaLaneLabel(lane)} skipped for quota budget: shared ledger lock could not be taken ` +
          `within ${lockTimeoutMs}ms (another process is reserving); spend denied rather than ` +
          'counted racily — no provider call made, disclosed.',
      };
    }
    try {
      return trySpendLocked(lane, n, now, spendOpts, visionRole);
    } finally {
      release();
    }
  };

  // Public trySpend is the sourcing entry point (premise/stock/hook
  // vision); the eyes chain reserves via reserveAttempt below.
  const trySpend = (
    lane: QuotaLane,
    n = 1,
    now: number = clock(),
    opts?: QuotaSpendOptions
  ): QuotaSpendResult => trySpendInternal(lane, n, now, opts, 'sourcing');

  // Batch 20B Files API sub-ledger: same ledger lock and
  // count-before-call rule as trySpend; denial is fail-closed.
  const reserveFilesApiCall = (op: FilesApiOp, now: number = clock()): FilesApiReserveResult => {
    const cap = config.filesApiDailyCap ?? FILES_API_DAILY_CAP;
    const opLabel = isFilesApiOp(op) ? op : 'unknown operation';
    const deny = (reason: string): FilesApiReserveResult => {
      const snap = snapshot(now).filesApi;
      return {
        allowed: false,
        op,
        spentToday: snap.spentToday,
        cap,
        remaining: isFilesApiOp(op) && isNearReferenceClock(now) ? snap.remaining : 0,
        stopped: snap.stopped,
        disclosure:
          `Gemini Files API ${opLabel} skipped for quota budget: ${reason} ` +
          `(dedicated Files sub-ledger ${snap.spentToday}/${cap} today, separate from the ` +
          `shared generate pool) — no provider call made, disclosed.`,
      };
    };
    // Batch 37: bogus op ("constructor") / corrupt clock deny before
    // any count is written.
    if (!isFilesApiOp(op)) return deny('unknown Files API operation (unmeasured)');
    if (!isNearReferenceClock(now)) return deny('corrupt or far-from-real-time clock (unmeasured day)');
    const release = acquireLedgerLock();
    if (!release) {
      return deny(
        `shared ledger lock could not be taken within ${lockTimeoutMs}ms (another process is reserving)`
      );
    }
    try {
      loadState();
      const day = quotaDayKey(now);
      state.filesApi = state.filesApi ?? {};
      const today = state.filesApi[day] ?? { calls: 0 };
      if (today.stopped) {
        return deny('Files lane stopped by a provider 429 earlier today');
      }
      if (cap === 0) return deny('Files API lane disabled (daily cap 0)');
      if (today.calls >= cap) return deny(`Files API cap ${today.calls}/${cap} used today`);
      today.calls += 1;
      state.filesApi[day] = today;
      persist();
      return {
        allowed: true,
        op,
        spentToday: today.calls,
        cap,
        remaining: Math.max(0, cap - today.calls),
        stopped: false,
        disclosure:
          `Gemini Files API ${op} counted (${today.calls}/${cap} dedicated sub-ledger today; ` +
          'file management, not shared generate quota).',
      };
    } finally {
      release();
    }
  };

  const noteFilesApiRateLimited = (now: number = clock()): { disclosure: string } => {
    if (!isNearReferenceClock(now)) {
      return {
        disclosure:
          'Gemini Files API returned 429 — Files lane stopped for this run; ' +
          'corrupt clock, stop could not be recorded against a day (unmeasured, disclosed).',
      };
    }
    const release = acquireLedgerLock();
    if (release) {
      try {
        loadState();
        const day = quotaDayKey(now);
        state.filesApi = state.filesApi ?? {};
        const today = state.filesApi[day] ?? { calls: 0 };
        today.stopped = true;
        state.filesApi[day] = today;
        persist();
      } finally {
        release();
      }
    }
    // Even if the lock could not be taken, the caller stops its
    // own lane for this run; the disclosure says the stop may not
    // have persisted rather than pretending it did.
    return {
      disclosure:
        'Gemini Files API returned 429 — Files lane stopped for the rest of today; ' +
        'no further upload/poll/delete attempted' +
        (release ? ' (stop recorded in the shared ledger).' : ' (ledger lock busy; stop held for this run, may not have persisted).'),
    };
  };

  return {
    config,
    snapshot,
    remaining: (lane, now = clock()) =>
      isQuotaLane(lane) ? snapshot(now).lanes[lane].remainingSpendable : 0,
    trySpend,
    reserveAttempt: (lane, opts) => {
      const reserve: QuotaReserveAttempt = () => {
        // reserveAttempt('vision') is the eyes frame-inspection
        // chain (its only production caller); sourcing vision goes
        // through trySpend and carries the extra eyes-slot floor.
        const r = trySpendInternal(
          lane, 1, clock(), opts, lane === 'vision' ? 'eyes' : 'sourcing');
        return { allowed: r.allowed, disclosure: r.disclosure, lane };
      };
      OWNER_ISSUED_RESERVATIONS.add(reserve);
      return reserve;
    },
    reserveFilesApiCall,
    noteFilesApiRateLimited,
    skipDisclosure: (lane, fallbackDescription, now = clock()) => {
      const fallback = cleanDisclosureText(fallbackDescription, 300) || 'fallback used instead';
      if (!isQuotaLane(lane) || !isNearReferenceClock(now)) {
        return `unknown quota lane skipped for quota budget: lane/clock unmeasured; ${fallback}.`;
      }
      const snap = snapshot(now);
      const l = snap.lanes[lane];
      return (
        `${quotaLaneLabel(lane)} skipped for quota budget: lane ${l.spentToday}/${l.cap} used today, ` +
        `shared pool ${snap.totalSpentToday}/${config.totalDaily} (generation+critique protected; ` +
        `capped lanes cannot draw the ${config.reserve}-call reserve); ${fallback}.`
      );
    },
  };
}

let shared: QuotaBudget | null = null;

/**
 * Process-wide budget on the default ledger file. Coordinators wire
 * lanes through this one instance so generation/vision/STT/critique
 * all draw the same pool. External sweep/ML runners should record
 * against the same file (data/cache/quota_budget.json) or have their
 * spend recorded for them — see module header.
 */
export function getSharedQuotaBudget(): QuotaBudget {
  if (!shared) shared = createQuotaBudget();
  return shared;
}

/** Test hook: forget the shared instance (does not touch the ledger file). */
export function resetSharedQuotaBudgetForTests(): void {
  shared = null;
}
