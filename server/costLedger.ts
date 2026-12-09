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

export function sanitizeProvenance(p?: CostProvenance | null): CostProvenance | undefined {
  if (!p) return undefined;
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined);
  const techniqueIds = Array.isArray(p.techniqueIds)
    ? [...new Set(p.techniqueIds.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim().slice(0, 80)))].slice(0, 32)
    : undefined;
  const out: CostProvenance = {};
  if (str(p.editPlanVersion)) out.editPlanVersion = str(p.editPlanVersion);
  if (str(p.recipeId)) out.recipeId = str(p.recipeId);
  if (str(p.recipeVersion)) out.recipeVersion = str(p.recipeVersion);
  if (techniqueIds && techniqueIds.length > 0) out.techniqueIds = techniqueIds;
  return Object.keys(out).length > 0 ? out : undefined;
}

export function emptyCostLedger(): CostLedger {
  return { version: 1, totalUsd: 0, unknownCostEvents: 0, byDayUsd: {}, byMonthUsd: {}, recentEntries: [] };
}

export function isCostLedger(v: unknown): v is CostLedger {
  if (!v || typeof v !== 'object') return false;
  const l = v as Partial<CostLedger>;
  return (
    l.version === 1 &&
    typeof l.totalUsd === 'number' && Number.isFinite(l.totalUsd) &&
    typeof l.unknownCostEvents === 'number' &&
    typeof l.byDayUsd === 'object' && l.byDayUsd !== null &&
    typeof l.byMonthUsd === 'object' && l.byMonthUsd !== null &&
    Array.isArray(l.recentEntries)
  );
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Record one spend event into the aggregates. Mutates and returns the ledger. */
export function recordCost(
  ledger: CostLedger,
  entry: { at?: string; stage: string; costUsd: number; costUnknown?: boolean; jobId?: string; runId?: string } & CostProvenance
): CostLedger {
  const at = entry.at && !Number.isNaN(Date.parse(entry.at)) ? entry.at : new Date().toISOString();
  const cost = Number.isFinite(entry.costUsd) && entry.costUsd > 0 ? entry.costUsd : 0;
  ledger.totalUsd = round6(ledger.totalUsd + cost);
  if (entry.costUnknown) ledger.unknownCostEvents += 1;
  const day = at.slice(0, 10);
  const month = at.slice(0, 7);
  ledger.byDayUsd[day] = round6((ledger.byDayUsd[day] ?? 0) + cost);
  ledger.byMonthUsd[month] = round6((ledger.byMonthUsd[month] ?? 0) + cost);
  // Bound day buckets (keep newest); month buckets are tiny and kept.
  const days = Object.keys(ledger.byDayUsd).sort();
  for (const d of days.slice(0, Math.max(0, days.length - MAX_DAY_BUCKETS))) delete ledger.byDayUsd[d];
  ledger.recentEntries = [
    {
      at,
      stage: String(entry.stage ?? '').slice(0, 120),
      costUsd: cost,
      ...(entry.costUnknown ? { costUnknown: true } : {}),
      ...(entry.jobId ? { jobId: entry.jobId.slice(0, 80) } : {}),
      ...(entry.runId ? { runId: entry.runId.slice(0, 80) } : {}),
      ...sanitizeProvenance(entry),
    },
    ...ledger.recentEntries,
  ].slice(0, MAX_RECENT_ENTRIES);
  return ledger;
}

/**
 * Seed a ledger from a pre-ledger audit log. Counts only retained events;
 * anything already truncated away stays unknown (named via seededFrom*).
 */
export function seedCostLedgerFromAudit(
  auditLog: Array<{ timestamp: string; stage?: string; costUsd: number }>,
  nowIso: string = new Date().toISOString()
): CostLedger {
  const ledger = emptyCostLedger();
  ledger.seededAt = nowIso;
  ledger.seededFromAuditEvents = auditLog.length;
  // Oldest first so recentEntries ends newest-first.
  for (const ev of [...auditLog].reverse()) {
    recordCost(ledger, { at: ev.timestamp, stage: ev.stage ?? 'audit', costUsd: ev.costUsd });
  }
  return ledger;
}

export function ledgerSpend(ledger: CostLedger, nowIso: string = new Date().toISOString()): {
  todayUsd: number;
  monthUsd: number;
  totalUsd: number;
  unknownCostEvents: number;
} {
  return {
    todayUsd: ledger.byDayUsd[nowIso.slice(0, 10)] ?? 0,
    monthUsd: ledger.byMonthUsd[nowIso.slice(0, 7)] ?? 0,
    totalUsd: ledger.totalUsd,
    unknownCostEvents: ledger.unknownCostEvents,
  };
}
