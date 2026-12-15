/**
 * Persistent cost ledger, separate from the audit log.
 *
 * The audit log is a 250-event *view* (appendAuditEvent truncates it), but
 * day/month spend caps were computed from that same truncated log — heavy
 * use silently forgot spend and the caps under-counted (Round 1 P1).
 * This ledger keeps aggregate buckets (per UTC day, per month, lifetime)
 * that are never truncated, plus a bounded ring of recent entries for
 * provenance. It lives on the workspace JSON as `costLedger`.
 *
 * Honesty rules (unchanged from Round 1):
 * - Unknown model cost is recorded as $0 AND counted in unknownCostEvents,
 *   so "spent $0" is never confused with "cost unknown".
 * - Seeding from a pre-ledger audit log counts only the events still
 *   retained; spend already truncated away is unknown, not invented —
 *   `seededFromAuditEvents` records exactly what the seed saw.
 * - Entries can carry edit-plan/recipe version + technique ids (W7
 *   taxonomy/DSL provenance) without affecting the amounts.
 *
 * Batch 77 (batch76 owner fix 2): live recordCost rejects entries
 * backdated >7 days (backdating evaded today/month caps; the seed
 * path alone buckets retained audit history), guarantee/phone/
 * sensitive stage+id+provenance text is withheld, never stored
 * verbatim (digit-folded incl. Bengali/Devanagari, leet-folded
 * guarantee/clearance), dust costs below round6 resolution count
 * as unknown instead of silent $0, a forged ledgerSpend clock
 * (future >5min / past >366d) reads unmeasured, isCostLedger
 * bounds totals/buckets/counts/text and rejects future entries/
 * buckets/seededAt, seed never stamps a future seededAt, and
 * getter inputs fail closed everywhere.
 */
export interface CostProvenance {
  editPlanVersion?: string;
  recipeId?: string;
  recipeVersion?: string;
  techniqueIds?: string[];
}

export interface CostLedgerEntry extends CostProvenance {
  at: string; // ISO timestamp
  stage: string;
  costUsd: number;
  costUnknown?: boolean;
  jobId?: string;
  runId?: string;
}

export interface CostLedger {
  version: 1;
  /** Lifetime known spend (USD). Unknown-cost events add $0 here. */
  totalUsd: number;
  unknownCostEvents: number;
  /** UTC day key YYYY-MM-DD -> known USD. Pruned after ~13 months. */
  byDayUsd: Record<string, number>;
  /** Month key YYYY-MM -> known USD. */
  byMonthUsd: Record<string, number>;
  /** Bounded provenance ring (newest first). Aggregates above are the truth. */
  recentEntries: CostLedgerEntry[];
  seededAt?: string;
  seededFromAuditEvents?: number;
}

const MAX_RECENT_ENTRIES = 200;
const MAX_DAY_BUCKETS = 400;
/** Single-event sanity bound; above it the cost is corrupt, not spend. */
const MAX_ENTRY_COST_USD = 10_000;
/** Clock-skew allowance before an entry counts as future spend. */
const FUTURE_SKEW_MS = 5 * 60_000;
/** Month-sum vs total tolerance (round6 drift over many events). */
const CONSISTENCY_TOL_USD = 0.01;
const DAY_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
/** Bidi/invisible + C0/C1 controls: stripped from provenance text. */
const INVISIBLE_OR_CONTROL =
  /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufe00-\ufe0f\ufeff\uffa0]/g;

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const stripInvisible = (s: string): string => s.replace(INVISIBLE_OR_CONTROL, '');

/** Batch77 bounds. */
const MAX_LEDGER_USD = 1_000_000;
const MAX_UNKNOWN_EVENTS = 1_000_000;
const MAX_DAY_BUCKET_KEYS = 400;
const MAX_MONTH_BUCKET_KEYS = 240;
const MAX_STAGE_CHARS = 120;
const MAX_ID_CHARS = 80;
const MAX_TECHNIQUE_IDS = 32;
/** Live entries may lag recording by a week, never backdate caps away. */
const MAX_BACKDATE_MS = 7 * 86_400_000;
/** Spend-clock past horizon (reporting); future skew is FUTURE_SKEW_MS. */
const SPEND_CLOCK_PAST_MS = 366 * 86_400_000;

/** Unicode decimal-digit block bases (Bengali 0x9e6, Devanagari
 *  0x966, Arabic-Indic, fullwidth, …) folded to ASCII before the
 *  phone screen, so non-ASCII-digit phones cannot slip through. */
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const leetFold = (t: string): string => t.toLowerCase()
  .replace(/4/g, 'a').replace(/@/g, 'a').replace(/1/g, 'i')
  .replace(/0/g, 'o').replace(/3/g, 'e').replace(/5/g, 's')
  .replace(/\$/g, 's').replace(/7/g, 't');
const SPELLED_DIGITS =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;

/** Guarantee/clearance claims, phone/email/credential-shaped text:
 *  never stored verbatim in stage, ids or provenance (batch77). */
function sensitiveText(t: string): boolean {
  const folded = foldDigits(t);
  const leet = leetFold(folded);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED_DIGITS.test(t)
    || /\bguarantee[ds]?\b/.test(leet)
    || /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/.test(leet)
    || /\bc[li1]earance\b|\bc[li1]eared\b/.test(folded.toLowerCase())
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(t);
}

function isRealDayKey(k: string): boolean {
  if (!DAY_KEY.test(k)) return false;
  const [y, m, d] = k.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function bucketsValid(buckets: unknown, kind: 'day' | 'month'): boolean {
  if (!isRec(buckets)) return false;
  const proto = Object.getPrototypeOf(buckets);
  if (proto !== Object.prototype && proto !== null) return false;
  const keys = Object.keys(buckets);
  if (keys.length > (kind === 'day' ? MAX_DAY_BUCKET_KEYS : MAX_MONTH_BUCKET_KEYS)) return false;
  // Future buckets are forged spend (skew may cross a UTC boundary).
  const horizon = new Date(Date.now() + FUTURE_SKEW_MS).toISOString();
  const maxKey = kind === 'day' ? horizon.slice(0, 10) : horizon.slice(0, 7);
  for (const k of keys) {
    // Prototype-pollution keys are never calendar buckets.
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return false;
    if (kind === 'day' ? !isRealDayKey(k) : !MONTH_KEY.test(k)) return false;
    if (k > maxKey) return false;
    const v = buckets[k];
    if (!fin(v) || v < 0 || v > MAX_LEDGER_USD) return false;
  }
  return true;
}

function entryValid(e: unknown): boolean {
  if (!isRec(e)) return false;
  if (typeof e.at !== 'string' || Number.isNaN(Date.parse(e.at))) return false;
  if (Date.parse(e.at) > Date.now() + FUTURE_SKEW_MS) return false;
  if (typeof e.stage !== 'string' || e.stage.length > MAX_STAGE_CHARS
    || sensitiveText(e.stage)) return false;
  if (!fin(e.costUsd) || e.costUsd < 0 || e.costUsd > MAX_ENTRY_COST_USD) return false;
  if (e.costUnknown !== undefined && typeof e.costUnknown !== 'boolean') return false;
  for (const f of ['jobId', 'runId', 'editPlanVersion', 'recipeId', 'recipeVersion'] as const) {
    if (e[f] !== undefined
      && (typeof e[f] !== 'string' || (e[f] as string).length > MAX_ID_CHARS
        || sensitiveText(e[f] as string))) return false;
  }
  if (e.techniqueIds !== undefined
    && (!Array.isArray(e.techniqueIds) || e.techniqueIds.length > MAX_TECHNIQUE_IDS
      || e.techniqueIds.some((t) => typeof t !== 'string'
        || t.length > MAX_ID_CHARS || sensitiveText(t)))) {
    return false;
  }
  return true;
}

/**
 * Internal consistency: month buckets (never pruned) must sum to the
 * lifetime total, and pruned day buckets must not exceed it. A ledger
 * that contradicts itself cannot support a spend claim (batch36:
 * legacy reported today/month 99 against total 0).
 */
function ledgerConsistent(l: CostLedger): boolean {
  const monthSum = Object.values(l.byMonthUsd).reduce((a, b) => a + b, 0);
  if (Math.abs(monthSum - l.totalUsd) > CONSISTENCY_TOL_USD) return false;
  const daySum = Object.values(l.byDayUsd).reduce((a, b) => a + b, 0);
  return daySum <= l.totalUsd + CONSISTENCY_TOL_USD;
}

export function sanitizeProvenance(p?: CostProvenance | null): CostProvenance | undefined {
  // Batch77: getter inputs fail closed (undefined), sensitive
  // guarantee/phone provenance is withheld, never stored verbatim.
  try {
    if (!p || typeof p !== 'object') return undefined;
    const str = (v: unknown) => {
      if (typeof v !== 'string') return undefined;
      const cleaned = stripInvisible(v).trim().slice(0, MAX_ID_CHARS);
      return cleaned && !sensitiveText(cleaned) ? cleaned : undefined;
    };
    const techniqueIds = Array.isArray(p.techniqueIds)
      ? [...new Set(p.techniqueIds.slice(0, MAX_TECHNIQUE_IDS)
        .map((t) => str(t)).filter((t): t is string => Boolean(t)))]
      : undefined;
    const out: CostProvenance = {};
    if (str(p.editPlanVersion)) out.editPlanVersion = str(p.editPlanVersion);
    if (str(p.recipeId)) out.recipeId = str(p.recipeId);
    if (str(p.recipeVersion)) out.recipeVersion = str(p.recipeVersion);
    if (techniqueIds && techniqueIds.length > 0) out.techniqueIds = techniqueIds;
    return Object.keys(out).length > 0 ? out : undefined;
  } catch {
    return undefined;
  }
}

export function emptyCostLedger(): CostLedger {
  return { version: 1, totalUsd: 0, unknownCostEvents: 0, byDayUsd: {}, byMonthUsd: {}, recentEntries: [] };
}

/**
 * Shape gate (batch36 fail-closed): negative/NaN/Infinity totals,
 * counts or buckets, prototype/bad-calendar bucket keys, and corrupt
 * recent entries all reject, so store reseeds instead of trusting a
 * corrupt ledger. Cross-bucket consistency is enforced separately by
 * ledgerSpend/recordCost (shape-valid but contradictory ledgers read
 * NaN / refuse new entries rather than being silently reseeded away).
 */
export function isCostLedger(v: unknown): v is CostLedger {
  // Batch77: bounded totals/buckets/counts, no future entries/
  // buckets/seededAt, getter inputs fail closed (false).
  try {
    if (!isRec(v)) return false;
    const l = v as Partial<CostLedger>;
    return (
      l.version === 1 &&
      fin(l.totalUsd) && l.totalUsd >= 0 && l.totalUsd <= MAX_LEDGER_USD &&
      Number.isInteger(l.unknownCostEvents) && (l.unknownCostEvents as number) >= 0
      && (l.unknownCostEvents as number) <= MAX_UNKNOWN_EVENTS &&
      bucketsValid(l.byDayUsd, 'day') &&
      bucketsValid(l.byMonthUsd, 'month') &&
      Array.isArray(l.recentEntries) && l.recentEntries.length <= MAX_RECENT_ENTRIES &&
      l.recentEntries.every(entryValid) &&
      (l.seededAt === undefined
        || (typeof l.seededAt === 'string' && !Number.isNaN(Date.parse(l.seededAt))
          && Date.parse(l.seededAt) <= Date.now() + FUTURE_SKEW_MS)) &&
      (l.seededFromAuditEvents === undefined
        || (Number.isInteger(l.seededFromAuditEvents)
          && (l.seededFromAuditEvents as number) >= 0
          && (l.seededFromAuditEvents as number) <= MAX_UNKNOWN_EVENTS))
    );
  } catch {
    return false;
  }
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

type CostEntryInput = {
  at?: string; stage: string; costUsd: number; costUnknown?: boolean;
  jobId?: string; runId?: string;
} & CostProvenance;

/** Shared recording core. `atMs` is pre-validated by the caller:
 *  live recordCost enforces the near-now window; only the seed
 *  path may bucket retained audit history at its real past date. */
function recordCostAt(ledger: CostLedger, entry: CostEntryInput, atMs: number): CostLedger {
  const at = new Date(atMs).toISOString();
  const costKnown = fin(entry.costUsd) && entry.costUsd >= 0 && entry.costUsd <= MAX_ENTRY_COST_USD;
  // Batch77 dust: a positive cost below round6 resolution would
  // vanish into exact $0 — count it unknown instead of silent $0.
  const dust = costKnown && entry.costUsd > 0 && round6(entry.costUsd) === 0;
  const cost = costKnown && !dust ? entry.costUsd : 0;
  // Unknown flag is preserved on the stored entry whenever the cost
  // is unknown for any reason (asserted, negative, NaN, absurd, dust).
  const costUnknown = entry.costUnknown === true || !costKnown || dust;
  ledger.totalUsd = round6(ledger.totalUsd + cost);
  if (costUnknown) ledger.unknownCostEvents += 1;
  const day = at.slice(0, 10);
  const month = at.slice(0, 7);
  ledger.byDayUsd[day] = round6((ledger.byDayUsd[day] ?? 0) + cost);
  ledger.byMonthUsd[month] = round6((ledger.byMonthUsd[month] ?? 0) + cost);
  // Bound day buckets (keep newest); month buckets are tiny and kept.
  const days = Object.keys(ledger.byDayUsd).sort();
  for (const d of days.slice(0, Math.max(0, days.length - MAX_DAY_BUCKETS))) delete ledger.byDayUsd[d];
  const cleanId = (v: unknown) => {
    if (typeof v !== 'string') return undefined;
    const cleaned = stripInvisible(v).trim().slice(0, MAX_ID_CHARS);
    return cleaned && !sensitiveText(cleaned) ? cleaned : undefined;
  };
  const rawStage = stripInvisible(String(entry.stage ?? '')).slice(0, MAX_STAGE_CHARS);
  ledger.recentEntries = [
    {
      at,
      // Batch77: guarantee/phone stage text is withheld, not stored.
      stage: sensitiveText(rawStage) ? 'withheld' : rawStage,
      costUsd: cost,
      ...(costUnknown ? { costUnknown: true } : {}),
      ...(cleanId(entry.jobId) ? { jobId: cleanId(entry.jobId) } : {}),
      ...(cleanId(entry.runId) ? { runId: cleanId(entry.runId) } : {}),
      ...sanitizeProvenance(entry),
    },
    ...ledger.recentEntries,
  ].slice(0, MAX_RECENT_ENTRIES);
  return ledger;
}

/**
 * Record one live spend event into the aggregates. Mutates and
 * returns the ledger. Rejects (throws, ledger untouched) a corrupt/
 * inconsistent ledger, future-dated spend, and spend backdated
 * more than 7 days (batch77: backdating evaded today/month caps;
 * retained-history bucketing belongs to seedCostLedgerFromAudit).
 * Corrupt/dust cost is recorded as unknown ($0 + unknownCostEvents
 * + costUnknown flag), never as exact $0. Timestamps bucket by UTC
 * instant, so offset timestamps land on their UTC day/month.
 */
export function recordCost(ledger: CostLedger, entry: CostEntryInput): CostLedger {
  let atMs: number;
  let plain: CostEntryInput;
  try {
    if (!isCostLedger(ledger) || !ledgerConsistent(ledger)) {
      throw new TypeError('cost ledger is corrupt or internally inconsistent; refusing to record into it');
    }
    if (!entry || typeof entry !== 'object') throw new TypeError('cost entry is not an object');
    const nowMs = Date.now();
    atMs = nowMs;
    if (entry.at !== undefined) {
      const parsed = typeof entry.at === 'string' ? Date.parse(entry.at) : NaN;
      // Unparseable timestamps keep the legacy fallback (the spend
      // just happened; bucketing it today fails safe for caps), but
      // a parsed future/backdated instant is rejected outright.
      // Messages never echo the supplied timestamp.
      if (Number.isFinite(parsed)) {
        if (parsed > nowMs + FUTURE_SKEW_MS) {
          throw new RangeError('cost entry timestamp is in the future; spend cannot be pre-recorded');
        }
        if (parsed < nowMs - MAX_BACKDATE_MS) {
          throw new RangeError('cost entry timestamp is backdated beyond the live recording window; spend cannot be backdated out of the caps');
        }
        atMs = parsed;
      }
    }
    // Snapshot fields before mutating, so a throwing getter
    // leaves the ledger untouched and cannot echo its value.
    plain = {
      stage: entry.stage, costUsd: entry.costUsd,
      costUnknown: entry.costUnknown, jobId: entry.jobId,
      runId: entry.runId, editPlanVersion: entry.editPlanVersion,
      recipeId: entry.recipeId, recipeVersion: entry.recipeVersion,
      techniqueIds: Array.isArray(entry.techniqueIds)
        ? entry.techniqueIds.slice(0, MAX_TECHNIQUE_IDS) : entry.techniqueIds,
    };
  } catch (err) {
    if (err instanceof TypeError || err instanceof RangeError) throw err;
    throw new TypeError('cost entry is corrupt; refusing to record it');
  }
  return recordCostAt(ledger, plain, atMs);
}

/**
 * Seed a ledger from a pre-ledger audit log. Counts only retained events;
 * anything already truncated away stays unknown (named via seededFrom*).
 * Events with unparseable/future timestamps cannot be bucketed honestly:
 * they count as unknown-cost events instead of being re-dated to today.
 */
export function seedCostLedgerFromAudit(
  auditLog: Array<{ timestamp: string; stage?: string; costUsd: number }>,
  nowIso: string = new Date().toISOString()
): CostLedger {
  const ledger = emptyCostLedger();
  const nowMs = Date.now();
  const seededMs = typeof nowIso === 'string' ? Date.parse(nowIso) : NaN;
  // Batch77: never stamp a future (or far-past forged) seededAt —
  // clamp to real now; isCostLedger rejects forged future stamps.
  ledger.seededAt = Number.isFinite(seededMs)
    && seededMs <= nowMs + FUTURE_SKEW_MS
    && seededMs >= nowMs - SPEND_CLOCK_PAST_MS
    ? new Date(seededMs).toISOString()
    : new Date(nowMs).toISOString();
  let events: Array<{ timestamp: string; stage?: string; costUsd: number }> = [];
  try {
    // Retained audit views are bounded (250); cap seed work and
    // count any excess as unknown rather than scanning unbounded.
    const all = Array.isArray(auditLog) ? auditLog : [];
    events = all.slice(0, 10_000);
    if (all.length > events.length) {
      ledger.unknownCostEvents += all.length - events.length;
    }
    ledger.seededFromAuditEvents = Math.min(all.length, MAX_UNKNOWN_EVENTS);
  } catch {
    events = [];
    ledger.unknownCostEvents += 1;
    ledger.seededFromAuditEvents = 0;
  }
  // Oldest first so recentEntries ends newest-first. Retained
  // audit history buckets at its real past date via the internal
  // path — live recordCost's backdate window does not apply here.
  for (const ev of [...events].reverse()) {
    try {
      const atMs = ev && typeof ev.timestamp === 'string' ? Date.parse(ev.timestamp) : NaN;
      if (!Number.isFinite(atMs) || atMs > nowMs + FUTURE_SKEW_MS) {
        ledger.unknownCostEvents += 1;
        continue;
      }
      recordCostAt(ledger, { stage: ev.stage ?? 'audit', costUsd: ev.costUsd }, atMs);
    } catch {
      ledger.unknownCostEvents += 1;
    }
  }
  return ledger;
}

export function ledgerSpend(ledger: CostLedger, nowIso: string = new Date().toISOString()): {
  todayUsd: number;
  monthUsd: number;
  totalUsd: number;
  unknownCostEvents: number;
} {
  // Never throws (batch36: missing buckets used to crash the read).
  // Corrupt/inconsistent ledgers and unparseable clocks read NaN
  // (unmeasured) so checkCostLimits blocks instead of understating
  // spend (batch27). Windows are UTC, matching recordCost bucketing.
  // Batch77: a forged clock (future >5min, past >366d — e.g. 2999
  // or 2020) reads unmeasured windows, never $0; getter ledgers
  // read NaN, never throw.
  let unknownCostEvents = NaN;
  try {
    unknownCostEvents =
      isRec(ledger) && Number.isInteger(ledger.unknownCostEvents)
        && (ledger.unknownCostEvents as number) >= 0
        && (ledger.unknownCostEvents as number) <= MAX_UNKNOWN_EVENTS
        ? (ledger.unknownCostEvents as number)
        : NaN;
    if (!isCostLedger(ledger) || !ledgerConsistent(ledger)) {
      return { todayUsd: NaN, monthUsd: NaN, totalUsd: NaN, unknownCostEvents };
    }
  } catch {
    return { todayUsd: NaN, monthUsd: NaN, totalUsd: NaN, unknownCostEvents: NaN };
  }
  const clockMs = typeof nowIso === 'string' ? Date.parse(nowIso) : NaN;
  const realNowMs = Date.now();
  const clockOk = Number.isFinite(clockMs)
    && clockMs <= realNowMs + FUTURE_SKEW_MS
    && clockMs >= realNowMs - SPEND_CLOCK_PAST_MS;
  if (!clockOk) {
    return { todayUsd: NaN, monthUsd: NaN, totalUsd: ledger.totalUsd, unknownCostEvents };
  }
  const utcNow = new Date(clockMs).toISOString();
  const todayUsd = ledger.byDayUsd[utcNow.slice(0, 10)] ?? 0;
  const monthUsd = ledger.byMonthUsd[utcNow.slice(0, 7)] ?? 0;
  // A day inside its month cannot exceed the month, and neither
  // window can exceed the lifetime total.
  if (todayUsd > monthUsd + CONSISTENCY_TOL_USD
    || monthUsd > ledger.totalUsd + CONSISTENCY_TOL_USD) {
    return { todayUsd: NaN, monthUsd: NaN, totalUsd: NaN, unknownCostEvents };
  }
  return { todayUsd, monthUsd, totalUsd: ledger.totalUsd, unknownCostEvents };
}
