/**
 * Batch 25A — batch calendar planner + first-3-seconds live trial harness (dry).
 *
 * Successors to the two options specced-but-not-built in
 * docs/batch24-new-options.md. Both halves are pure functions:
 *  - no provider calls, no network, no clock reads (every date/timezone is
 *    passed in by the caller; the core never reads the system clock),
 *  - nothing auto-posts: every plan ends in explicit manual human steps,
 *  - approval + licence gates are fail-closed: a reel that is not both
 *    human-approved AND licence-cleared can be tentatively scheduled so the
 *    buyer sees the shape of the week, but it can never be marked 'ready'.
 *    Rejected reels and blocked/expired licences are not scheduled at all.
 *  - every quota number is a disclosed planning estimate, not a measured
 *    provider cost; every trial threshold is an uncalibrated planning
 *    default, not a validated statistical rule (see UNCALIBRATED_DISCLOSURE).
 *
 * Quota lane names mirror server/quotaBudget.ts (generation / critique /
 * vision / tts) so a later wiring batch can feed these estimates into that
 * budget without renaming. This module does not import it: estimates here
 * are planning numbers, the server module owns actual spend decisions.
 */

export const BATCH25_VERSION = 'batch25a-2026-12-14';

export const MANUAL_POSTING_NOTE =
  'Manual posting only. ProofCut never auto-posts; a human uploads, checks and presses post.';

export const UNCALIBRATED_DISCLOSURE =
  'Uncalibrated planning defaults: quota estimates, cooldowns, minimum sample sizes and stop-rule ' +
  'thresholds in this module are disclosed heuristics chosen for planning, not measured provider ' +
  'costs or validated statistics. No live trial has been run through this harness yet, so no ' +
  'hook-performance claim may be drawn from a plan alone — only from recorded results, and even ' +
  'then small samples stay inconclusive.';

/* ------------------------------------------------------------------ */
/* Shared types                                                        */
/* ------------------------------------------------------------------ */

export type ApprovalStatus = 'approved' | 'pending' | 'changes-requested' | 'rejected';
export type LicenceStatus = 'cleared' | 'unknown' | 'pending' | 'blocked' | 'expired';

export type QuotaLaneName = 'generation' | 'critique' | 'vision' | 'tts';

export interface QuotaEstimate {
  generation: number;
  critique: number;
  vision: number;
  tts: number;
  total: number;
  /** Why these numbers: measured, caller-supplied, or planning default. */
  basis: string;
}

/**
 * Planning default per planned generation: one generation call + one
 * critique call. Vision/TTS default to 0 and are added only when the reel
 * declares it needs them. Uncalibrated — see UNCALIBRATED_DISCLOSURE.
 */
export const DEFAULT_QUOTA_PER_GENERATION: Record<QuotaLaneName, number> = {
  generation: 1,
  critique: 1,
  vision: 0,
  tts: 0,
};

const quota = (
  lanes: Partial<Record<QuotaLaneName, number>>,
  basis: string,
): QuotaEstimate => {
  const q = {
    generation: lanes.generation ?? 0,
    critique: lanes.critique ?? 0,
    vision: lanes.vision ?? 0,
    tts: lanes.tts ?? 0,
  };
  for (const [lane, v] of Object.entries(q)) {
    if (!Number.isFinite(v) || v < 0) throw new TypeError(`quota lane ${lane} must be a finite number >= 0`);
  }
  return { ...q, total: q.generation + q.critique + q.vision + q.tts, basis };
};

const addQuota = (a: QuotaEstimate, b: QuotaEstimate, basis: string): QuotaEstimate =>
  quota(
    {
      generation: a.generation + b.generation,
      critique: a.critique + b.critique,
      vision: a.vision + b.vision,
      tts: a.tts + b.tts,
    },
    basis,
  );

export const zeroQuota = (basis: string): QuotaEstimate => quota({}, basis);

/* ------------------------------------------------------------------ */
/* Date helpers — calendar dates are YYYY-MM-DD keys in a named zone   */
/* ------------------------------------------------------------------ */

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function assertDateKey(key: string, field: string): string {
  if (!DATE_KEY_RE.test(key)) throw new TypeError(`${field} must be a YYYY-MM-DD date key, got ${JSON.stringify(key)}`);
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new TypeError(`${field} is not a real calendar date: ${key}`);
  }
  return key;
}

const toUtcMs = (key: string): number => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

const fromUtcMs = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export function addDaysToDateKey(key: string, days: number): string {
  assertDateKey(key, 'dateKey');
  if (!Number.isInteger(days)) throw new TypeError('days must be an integer');
  return fromUtcMs(toUtcMs(key) + days * 86_400_000);
}

/** Signed whole days from a to b (b - a). */
export function diffDateKeys(a: string, b: string): number {
  assertDateKey(a, 'a');
  assertDateKey(b, 'b');
  return Math.round((toUtcMs(b) - toUtcMs(a)) / 86_400_000);
}

/** 0 = Sunday … 6 = Saturday, for the calendar date itself (zone-independent). */
export function weekdayOfDateKey(key: string): number {
  assertDateKey(key, 'dateKey');
  return new Date(toUtcMs(key)).getUTCDay();
}

export function assertTimeZone(timeZone: string): string {
  if (!timeZone || typeof timeZone !== 'string') throw new TypeError('timeZone must be an IANA zone name');
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
  } catch {
    throw new TypeError(`unknown IANA timeZone: ${JSON.stringify(timeZone)}`);
  }
  return timeZone;
}

const zoneOffsetMinutes = (utcMs: number, timeZone: string): number => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(utcMs));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? NaN);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
  return Math.round((asUtc - utcMs) / 60_000);
};

/**
 * Convert a wall-clock date+time in a named zone to the UTC instant (ISO).
 * Two-pass offset resolution so DST transitions land on the intended local
 * time. A wall time inside a spring-forward gap resolves to the instant the
 * offset iteration converges on; callers should avoid gap times.
 */
export function zonedLocalToUtcISO(dateKey: string, timeLocal: string, timeZone: string): string {
  assertDateKey(dateKey, 'dateKey');
  if (!TIME_RE.test(timeLocal)) throw new TypeError(`time must be HH:MM (24h), got ${JSON.stringify(timeLocal)}`);
  assertTimeZone(timeZone);
  const [h, min] = timeLocal.split(':').map(Number);
  const wallAsUtc = toUtcMs(dateKey) + (h * 60 + min) * 60_000;
  let utcMs = wallAsUtc - zoneOffsetMinutes(wallAsUtc, timeZone) * 60_000;
  utcMs = wallAsUtc - zoneOffsetMinutes(utcMs, timeZone) * 60_000;
  return new Date(utcMs).toISOString();
}

/* ------------------------------------------------------------------ */
/* 1. Batch calendar planner                                           */
/* ------------------------------------------------------------------ */

export type GenerationState = 'already-generated' | 'needs-generation' | 'needs-regeneration' | 'unknown';

export interface CalendarReel {
  id: string;
  title: string;
  approvalStatus: ApprovalStatus;
  licenceStatus: LicenceStatus;
  /** Normalised topic key for cooldown spacing, e.g. "index-funds". */
  topicKey?: string;
  niche?: string;
  seriesId?: string;
  /** Position inside the series; lower posts first. Required with seriesId. */
  seriesIndex?: number;
  /** Higher schedules earlier among otherwise-eligible reels. Default 0. */
  priority?: number;
  generationState?: GenerationState;
  needsVision?: boolean;
  needsTts?: boolean;
  /** Caller-supplied quota override for this reel's generation. */
  quotaOverride?: Partial<Record<QuotaLaneName, number>>;
  earliestDateKey?: string;
  latestDateKey?: string;
}

export interface CalendarOptions {
  /** First calendar date of the plan (YYYY-MM-DD), in timeZone. Passed in — never read from a clock. */
  startDateKey: string;
  timeZone: string;
  /** Days from startDateKey the planner may use. Default 14. */
  horizonDays?: number;
  /** Local posting times, one slot each. Default ['19:00']. */
  postingTimesLocal?: string[];
  /** Allowed weekdays, 0=Sunday … 6=Saturday. Default: every day. */
  allowedWeekdays?: number[];
  /**
   * Minimum whole days between two reels sharing a topicKey.
   * Planning default 3; 0 disables topic spacing (duplicates may then share a day).
   */
  topicCooldownDays?: number;
  /** Minimum whole days between consecutive series episodes. Default 1; 0 allows same-day later slots. */
  seriesMinGapDays?: number;
  /** Days before posting that generation should be done. Default 2. */
  generationLeadDays?: number;
  quotaPerGeneration?: Partial<Record<QuotaLaneName, number>>;
  /** Optional cap on estimated calls due on any one generation-due date; over-cap dates are flagged, not moved. */
  dailyQuotaCallBudget?: number;
}

export interface ManualStep {
  step: string;
  owner: 'human';
  done: false;
}

export type CalendarReadiness = 'ready' | 'tentative-blocked';

export interface CalendarEntry {
  reelId: string;
  title: string;
  dateKey: string;
  slotIndex: number;
  timeLocal: string;
  timeZone: string;
  /** e.g. 2026-12-15T19:00 Asia/Kolkata */
  localDateTime: string;
  utcISO: string;
  readiness: CalendarReadiness;
  /** Gate blockers; empty iff readiness is 'ready'. */
  blockers: string[];
  warnings: string[];
  topicKey: string | null;
  seriesId: string | null;
  seriesIndex: number | null;
  generationState: GenerationState;
  generationDueDateKey: string | null;
  quotaEstimate: QuotaEstimate;
  manualPostingSteps: ManualStep[];
  autoPost: false;
}

export interface UnscheduledReel {
  reelId: string;
  title: string;
  reasons: string[];
}

export interface CalendarPlan {
  version: string;
  startDateKey: string;
  endDateKey: string;
  timeZone: string;
  entries: CalendarEntry[];
  unscheduled: UnscheduledReel[];
  summary: {
    ready: number;
    tentativeBlocked: number;
    unscheduled: number;
    slotsAvailable: number;
    slotsUsed: number;
  };
  quotaTotals: QuotaEstimate;
  quotaByGenerationDueDate: Array<{
    dateKey: string;
    estimate: QuotaEstimate;
    reelIds: string[];
    overDailyBudget: boolean | null;
  }>;
  manualPostingNote: string;
  disclosure: string;
}

const normTopic = (t?: string): string | null => {
  const n = (t ?? '').trim().toLowerCase().replace(/\s+/g, '-');
  return n === '' ? null : n;
};

const gateBlockers = (reel: CalendarReel): string[] => {
  const blockers: string[] = [];
  if (reel.approvalStatus !== 'approved') {
    blockers.push(`approval-${reel.approvalStatus}: human approval must be recorded before posting`);
  }
  if (reel.licenceStatus !== 'cleared') {
    blockers.push(`licence-${reel.licenceStatus}: licence must be verified cleared in the licence ledger before posting`);
  }
  return blockers;
};

const manualSteps = (reel: CalendarReel, blockers: string[]): ManualStep[] => {
  const steps: string[] = [];
  if (reel.approvalStatus !== 'approved') steps.push('Obtain and record human approval for this exact cut');
  if (reel.licenceStatus !== 'cleared') steps.push('Verify every clip/music licence is cleared and record it in the licence ledger');
  steps.push(
    'Re-watch the final export end to end (hook, captions, cover, safe zones)',
    'Export the final file and caption text from ProofCut',
    'Open the platform app/site yourself and start a new post manually',
    'Upload the file, paste the caption, set the cover frame',
    'Check the preview for cropped captions/text, then press post yourself',
    'Record the posted URL and timestamp back in ProofCut',
  );
  void blockers;
  return steps.map((step) => ({ step, owner: 'human' as const, done: false as const }));
};

const reelQuota = (reel: CalendarReel, perGeneration: Record<QuotaLaneName, number>): QuotaEstimate => {
  const state = reel.generationState ?? 'unknown';
  if (state === 'already-generated' && !reel.quotaOverride) {
    return zeroQuota('already-generated: no further generation calls estimated');
  }
  if (reel.quotaOverride) {
    return quota(reel.quotaOverride, 'caller-supplied per-reel quota override (planning estimate)');
  }
  const lanes: Partial<Record<QuotaLaneName, number>> = { ...perGeneration };
  if (reel.needsVision && (lanes.vision ?? 0) === 0) lanes.vision = 1;
  if (reel.needsTts && (lanes.tts ?? 0) === 0) lanes.tts = 1;
  const basis =
    state === 'unknown'
      ? 'generation state unknown: counted as needs-generation until confirmed (planning default, uncalibrated)'
      : `${state}: planning default per generation (uncalibrated)`;
  return quota(lanes, basis);
};

interface Slot {
  dateKey: string;
  slotIndex: number;
  timeLocal: string;
  order: number;
}

export function planBatchCalendar(reels: CalendarReel[], options: CalendarOptions): CalendarPlan {
  const startDateKey = assertDateKey(options.startDateKey, 'startDateKey');
  const timeZone = assertTimeZone(options.timeZone);
  const horizonDays = options.horizonDays ?? 14;
  if (!Number.isInteger(horizonDays) || horizonDays < 1) throw new TypeError('horizonDays must be an integer >= 1');
  const postingTimes = options.postingTimesLocal ?? ['19:00'];
  if (postingTimes.length === 0) throw new TypeError('postingTimesLocal must contain at least one HH:MM time');
  for (const t of postingTimes) if (!TIME_RE.test(t)) throw new TypeError(`posting time must be HH:MM (24h), got ${JSON.stringify(t)}`);
  const sortedTimes = [...postingTimes].sort();
  const allowedWeekdays = options.allowedWeekdays ?? [0, 1, 2, 3, 4, 5, 6];
  if (allowedWeekdays.length === 0 || allowedWeekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
    throw new TypeError('allowedWeekdays must be a non-empty list of integers 0-6');
  }
  const topicCooldownDays = options.topicCooldownDays ?? 3;
  const seriesMinGapDays = options.seriesMinGapDays ?? 1;
  const generationLeadDays = options.generationLeadDays ?? 2;
  for (const [name, v] of [['topicCooldownDays', topicCooldownDays], ['seriesMinGapDays', seriesMinGapDays], ['generationLeadDays', generationLeadDays]] as const) {
    if (!Number.isInteger(v) || v < 0) throw new TypeError(`${name} must be an integer >= 0`);
  }
  if (options.dailyQuotaCallBudget !== undefined && (!Number.isFinite(options.dailyQuotaCallBudget) || options.dailyQuotaCallBudget < 0)) {
    throw new TypeError('dailyQuotaCallBudget must be a finite number >= 0');
  }
  const perGeneration: Record<QuotaLaneName, number> = { ...DEFAULT_QUOTA_PER_GENERATION, ...options.quotaPerGeneration };

  const endDateKey = addDaysToDateKey(startDateKey, horizonDays - 1);
  const slots: Slot[] = [];
  for (let d = 0; d < horizonDays; d++) {
    const dateKey = addDaysToDateKey(startDateKey, d);
    if (!allowedWeekdays.includes(weekdayOfDateKey(dateKey))) continue;
    sortedTimes.forEach((timeLocal, slotIndex) => slots.push({ dateKey, slotIndex, timeLocal, order: slots.length }));
  }

  const unscheduled: UnscheduledReel[] = [];
  const seenIds = new Set<string>();
  const candidates: Array<{ reel: CalendarReel; inputIndex: number }> = [];

  reels.forEach((reel, inputIndex) => {
    if (!reel.id || !reel.title) throw new TypeError('every reel needs a non-empty id and title');
    if (reel.earliestDateKey) assertDateKey(reel.earliestDateKey, `reel ${reel.id} earliestDateKey`);
    if (reel.latestDateKey) assertDateKey(reel.latestDateKey, `reel ${reel.id} latestDateKey`);
    if (seenIds.has(reel.id)) {
      unscheduled.push({ reelId: reel.id, title: reel.title, reasons: ['duplicate-reel-id: id already present in this batch'] });
      return;
    }
    seenIds.add(reel.id);
    if (reel.seriesId !== undefined && reel.seriesIndex === undefined) {
      unscheduled.push({ reelId: reel.id, title: reel.title, reasons: ['series-index-missing: series order cannot be preserved without seriesIndex'] });
      return;
    }
    if (reel.approvalStatus === 'rejected') {
      unscheduled.push({ reelId: reel.id, title: reel.title, reasons: ['approval-rejected: rejected reels are never scheduled'] });
      return;
    }
    if (reel.licenceStatus === 'blocked' || reel.licenceStatus === 'expired') {
      unscheduled.push({ reelId: reel.id, title: reel.title, reasons: [`licence-${reel.licenceStatus}: blocked/expired licences are never scheduled`] });
      return;
    }
    candidates.push({ reel, inputIndex });
  });

  // Series predecessor = previous episode by seriesIndex (input order breaks
  // duplicate-index ties, and the later duplicate is refused outright).
  const predecessorOf = new Map<string, string>();
  const seriesGroups = new Map<string, Array<{ reel: CalendarReel; inputIndex: number }>>();
  for (const c of candidates) {
    if (!c.reel.seriesId) continue;
    const group = seriesGroups.get(c.reel.seriesId) ?? [];
    group.push(c);
    seriesGroups.set(c.reel.seriesId, group);
  }
  const refused = new Set<string>();
  for (const group of seriesGroups.values()) {
    group.sort((a, b) => (a.reel.seriesIndex! - b.reel.seriesIndex!) || (a.inputIndex - b.inputIndex));
    for (let i = 1; i < group.length; i++) {
      if (group[i].reel.seriesIndex === group[i - 1].reel.seriesIndex) {
        refused.add(group[i].reel.id);
        unscheduled.push({
          reelId: group[i].reel.id, title: group[i].reel.title,
          reasons: [`duplicate-series-index: series ${group[i].reel.seriesId} already has episode ${group[i].reel.seriesIndex}`],
        });
      } else {
        predecessorOf.set(group[i].reel.id, group[i - 1].reel.id);
      }
    }
  }
  // A predecessor refused before candidate stage (rejected approval,
  // blocked/expired licence, duplicate id/index) still blocks its
  // successors: series order must not silently skip an episode. A
  // predecessor absent from the batch entirely is assumed already posted.
  const candidateIds = new Set(candidates.map((c) => c.reel.id));
  const fullSeries = new Map<string, CalendarReel[]>();
  const seenForSeries = new Set<string>();
  for (const reel of reels) {
    if (!reel.seriesId || reel.seriesIndex === undefined || seenForSeries.has(reel.id)) continue;
    seenForSeries.add(reel.id);
    fullSeries.set(reel.seriesId, [...(fullSeries.get(reel.seriesId) ?? []), reel]);
  }
  for (const group of fullSeries.values()) {
    group.sort((a, b) => a.seriesIndex! - b.seriesIndex!);
    for (let i = 1; i < group.length; i++) {
      if (group[i].seriesIndex! > group[i - 1].seriesIndex! && !predecessorOf.has(group[i].id)) {
        predecessorOf.set(group[i].id, group[i - 1].id);
      }
    }
  }
  let cascaded = true;
  while (cascaded) {
    cascaded = false;
    for (const c of candidates) {
      if (refused.has(c.reel.id)) continue;
      const predId = predecessorOf.get(c.reel.id);
      if (predId && (!candidateIds.has(predId) || refused.has(predId))) {
        refused.add(c.reel.id);
        cascaded = true;
        unscheduled.push({
          reelId: c.reel.id, title: c.reel.title,
          reasons: [`series-predecessor-unscheduled: episode order cannot be preserved because ${predId} is not scheduled`],
        });
      }
    }
  }
  const queue = candidates.filter((c) => !refused.has(c.reel.id));

  const entries: CalendarEntry[] = [];
  const entryByReelId = new Map<string, CalendarEntry>();
  const usedSlotOrders = new Set<number>();
  const topicDates = new Map<string, string[]>();
  const decided = new Set<string>(unscheduled.map((u) => u.reelId));
  const pending = new Map(queue.map((c) => [c.reel.id, c]));

  const slotFits = (reel: CalendarReel, slot: Slot): boolean => {
    if (usedSlotOrders.has(slot.order)) return false;
    if (reel.earliestDateKey && diffDateKeys(reel.earliestDateKey, slot.dateKey) < 0) return false;
    if (reel.latestDateKey && diffDateKeys(slot.dateKey, reel.latestDateKey) < 0) return false;
    const predId = predecessorOf.get(reel.id);
    if (predId) {
      const pred = entryByReelId.get(predId);
      if (!pred) return false;
      // Strictly later slot, plus the minimum whole-day gap between episodes.
      const predOrder = slots.findIndex((s) => s.dateKey === pred.dateKey && s.slotIndex === pred.slotIndex);
      if (slot.order <= predOrder) return false;
      if (diffDateKeys(pred.dateKey, slot.dateKey) < seriesMinGapDays) return false;
    }
    const topic = normTopic(reel.topicKey);
    if (topic && topicCooldownDays > 0) {
      for (const other of topicDates.get(topic) ?? []) {
        if (Math.abs(diffDateKeys(other, slot.dateKey)) < topicCooldownDays) return false;
      }
    }
    return true;
  };

  // Greedy: among reels whose series predecessor is already placed, highest
  // priority first (input order breaks ties), each takes its earliest slot
  // satisfying window + series + topic-cooldown constraints. Disclosed
  // heuristic — it does not search for a globally optimal packing.
  while (pending.size > 0) {
    const eligible = [...pending.values()].filter((c) => {
      const predId = predecessorOf.get(c.reel.id);
      return !predId || entryByReelId.has(predId);
    });
    if (eligible.length === 0) {
      // Every remaining reel waits on a predecessor that was refused/unscheduled.
      for (const c of pending.values()) {
        unscheduled.push({
          reelId: c.reel.id, title: c.reel.title,
          reasons: [`series-predecessor-unscheduled: episode order cannot be preserved because ${predecessorOf.get(c.reel.id)} is not scheduled`],
        });
        decided.add(c.reel.id);
      }
      break;
    }
    eligible.sort((a, b) => ((b.reel.priority ?? 0) - (a.reel.priority ?? 0)) || (a.inputIndex - b.inputIndex));
    const { reel } = eligible[0];
    pending.delete(reel.id);
    decided.add(reel.id);

    const slot = slots.find((s) => slotFits(reel, s));
    if (!slot) {
      const reasons = ['no-slot-in-horizon: no free slot satisfies date window, series order and topic cooldown within the horizon'];
      if (reel.latestDateKey && diffDateKeys(reel.latestDateKey, startDateKey) > 0) reasons.push('latest-date-before-plan-start');
      if (reel.earliestDateKey && diffDateKeys(endDateKey, reel.earliestDateKey) > 0) reasons.push('earliest-date-after-horizon-end');
      unscheduled.push({ reelId: reel.id, title: reel.title, reasons });
      continue;
    }

    usedSlotOrders.add(slot.order);
    const topic = normTopic(reel.topicKey);
    if (topic) topicDates.set(topic, [...(topicDates.get(topic) ?? []), slot.dateKey]);
    const blockers = gateBlockers(reel);
    const generationState = reel.generationState ?? 'unknown';
    const warnings: string[] = [];
    if (!topic) warnings.push('topic-key-missing: topic cooldown spacing cannot be applied to this reel');
    if (generationState === 'unknown') warnings.push('generation-state-unknown: quota counted as needs-generation until confirmed');
    const generationDueDateKey =
      generationState === 'already-generated' && !reel.quotaOverride
        ? null
        : addDaysToDateKey(slot.dateKey, -generationLeadDays);
    if (generationDueDateKey && diffDateKeys(generationDueDateKey, startDateKey) > 0) {
      warnings.push('generation-due-before-plan-start: generation lead time is already overdue at plan start');
    }
    const entry: CalendarEntry = {
      reelId: reel.id,
      title: reel.title,
      dateKey: slot.dateKey,
      slotIndex: slot.slotIndex,
      timeLocal: slot.timeLocal,
      timeZone,
      localDateTime: `${slot.dateKey}T${slot.timeLocal} ${timeZone}`,
      utcISO: zonedLocalToUtcISO(slot.dateKey, slot.timeLocal, timeZone),
      readiness: blockers.length === 0 ? 'ready' : 'tentative-blocked',
      blockers,
      warnings,
      topicKey: topic,
      seriesId: reel.seriesId ?? null,
      seriesIndex: reel.seriesIndex ?? null,
      generationState,
      generationDueDateKey,
      quotaEstimate: reelQuota(reel, perGeneration),
      manualPostingSteps: manualSteps(reel, blockers),
      autoPost: false,
    };
    entries.push(entry);
    entryByReelId.set(reel.id, entry);
  }
  void decided;

  entries.sort((a, b) => a.utcISO.localeCompare(b.utcISO) || a.slotIndex - b.slotIndex);

  let quotaTotals = zeroQuota('sum of per-reel planning estimates (uncalibrated)');
  const byDue = new Map<string, { estimate: QuotaEstimate; reelIds: string[] }>();
  for (const entry of entries) {
    quotaTotals = addQuota(quotaTotals, entry.quotaEstimate, quotaTotals.basis);
    if (entry.generationDueDateKey && entry.quotaEstimate.total > 0) {
      const cur = byDue.get(entry.generationDueDateKey) ?? {
        estimate: zeroQuota('sum of planning estimates due this date (uncalibrated)'),
        reelIds: [],
      };
      cur.estimate = addQuota(cur.estimate, entry.quotaEstimate, cur.estimate.basis);
      cur.reelIds.push(entry.reelId);
      byDue.set(entry.generationDueDateKey, cur);
    }
  }

  return {
    version: BATCH25_VERSION,
    startDateKey,
    endDateKey,
    timeZone,
    entries,
    unscheduled,
    summary: {
      ready: entries.filter((e) => e.readiness === 'ready').length,
      tentativeBlocked: entries.filter((e) => e.readiness === 'tentative-blocked').length,
      unscheduled: unscheduled.length,
      slotsAvailable: slots.length,
      slotsUsed: entries.length,
    },
    quotaTotals,
    quotaByGenerationDueDate: [...byDue.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, v]) => ({
        dateKey,
        estimate: v.estimate,
        reelIds: v.reelIds,
        overDailyBudget:
          options.dailyQuotaCallBudget === undefined ? null : v.estimate.total > options.dailyQuotaCallBudget,
      })),
    manualPostingNote: MANUAL_POSTING_NOTE,
    disclosure: UNCALIBRATED_DISCLOSURE,
  };
}

/* ------------------------------------------------------------------ */
/* 2. First-3-seconds live trial harness (dry planning + recording)    */
/* ------------------------------------------------------------------ */

export interface HookVariant {
  id: string;
  label: string;
  /** The first-3s hook text/visual description being trialled. */
  hookDescription: string;
  approvalStatus: ApprovalStatus;
  licenceStatus: LicenceStatus;
  quotaOverride?: Partial<Record<QuotaLaneName, number>>;
}

export interface TrialStopRules {
  /** Minimum impressions before a cell/variant counts toward any verdict. Planning default 200. */
  minImpressionsPerCell: number;
  /** Stop when recorded quota spend reaches this many calls (null = no cap beyond plan budget). */
  maxQuotaCalls: number | null;
  /** Stop for futility when every non-anchor variant trails the anchor by at least this many percentage points at minimum sample. Planning default 10. */
  futilityMarginPp: number;
  /** Stop for quality when a cell at minimum sample has skip rate above this (0-1). Planning default 0.9. */
  skipRateCeiling: number;
}

export const DEFAULT_TRIAL_STOP_RULES: TrialStopRules = {
  minImpressionsPerCell: 200,
  maxQuotaCalls: null,
  futilityMarginPp: 10,
  skipRateCeiling: 0.9,
};

export interface TrialOptions {
  /** Variant every other variant is compared against. Must be one of variants. */
  anchorVariantId: string;
  replicatesPerCell?: number;
  /** Total estimated provider calls the trial may plan for; cells beyond it are marked over-budget. */
  quotaBudgetCalls?: number;
  quotaPerCell?: Partial<Record<QuotaLaneName, number>>;
  maxCells?: number;
  stopRules?: Partial<TrialStopRules>;
}

export type TrialCellStatus = 'planned' | 'blocked-gates' | 'over-budget';

export interface TrialCell {
  cellId: string;
  hookVariantId: string;
  niche: string;
  replicate: number;
  isAnchor: boolean;
  /** Deterministic run order (1-based), rotated across niches to spread order effects. */
  runOrder: number;
  status: TrialCellStatus;
  blockers: string[];
  quotaEstimate: QuotaEstimate;
  /** Cumulative estimated calls including this cell if it were run (blocked cells add 0). */
  cumulativeQuotaCalls: number;
  manualSteps: ManualStep[];
  autoPost: false;
}

export interface TrialPlan {
  version: string;
  anchorVariantId: string;
  niches: string[];
  cells: TrialCell[];
  droppedByMaxCells: number;
  quota: {
    budgetCalls: number | null;
    plannedCalls: number;
    overBudgetCalls: number;
    remainingCalls: number | null;
    fitsBudget: boolean | null;
    basis: string;
  };
  stopRules: TrialStopRules;
  resultSchema: typeof TRIAL_RESULT_SCHEMA;
  manualPostingNote: string;
  disclosure: string;
}

/** Recording schema for one posted trial cell. Counts, not vibes. */
export const TRIAL_RESULT_SCHEMA = {
  version: 'batch25-trial-result-1',
  requiredFields: [
    'cellId', 'postedAtISO', 'platform', 'impressions', 'stayedPast3s',
    'quotaCallsActual', 'recordedBy',
  ],
  optionalFields: ['skippedBefore3s', 'saves', 'shares', 'comments', 'postedUrl', 'notes'],
  notes:
    'stayedPast3s and skippedBefore3s are counts of impressions (not rates); ' +
    'stayedPast3s + skippedBefore3s must not exceed impressions. ' +
    'Record what the platform analytics actually showed; never back-fill or estimate counts.',
} as const;

export interface TrialResult {
  cellId: string;
  /** ISO timestamp the human actually posted (passed in, never clock-read here). */
  postedAtISO: string;
  platform: string;
  impressions: number;
  stayedPast3s: number;
  skippedBefore3s?: number;
  saves?: number;
  shares?: number;
  comments?: number;
  /** Actual provider calls this cell consumed, as recorded by the operator. */
  quotaCallsActual: number;
  recordedBy: string;
  postedUrl?: string;
  notes?: string;
}

export function planFirst3sTrial(
  variants: HookVariant[],
  niches: string[],
  options: TrialOptions,
): TrialPlan {
  if (variants.length === 0) throw new TypeError('at least one hook variant is required');
  if (niches.length === 0) throw new TypeError('at least one niche is required');
  const variantIds = new Set<string>();
  for (const v of variants) {
    if (!v.id || !v.label || !v.hookDescription) throw new TypeError('every variant needs id, label and hookDescription');
    if (variantIds.has(v.id)) throw new TypeError(`duplicate variant id: ${v.id}`);
    variantIds.add(v.id);
  }
  if (!variantIds.has(options.anchorVariantId)) {
    throw new TypeError(`anchorVariantId ${JSON.stringify(options.anchorVariantId)} is not one of the variants`);
  }
  const cleanNiches = niches.map((n) => n.trim()).filter(Boolean);
  if (cleanNiches.length !== niches.length || new Set(cleanNiches).size !== cleanNiches.length) {
    throw new TypeError('niches must be non-empty and unique');
  }
  const replicates = options.replicatesPerCell ?? 1;
  if (!Number.isInteger(replicates) || replicates < 1) throw new TypeError('replicatesPerCell must be an integer >= 1');
  if (options.quotaBudgetCalls !== undefined && (!Number.isFinite(options.quotaBudgetCalls) || options.quotaBudgetCalls < 0)) {
    throw new TypeError('quotaBudgetCalls must be a finite number >= 0');
  }
  if (options.maxCells !== undefined && (!Number.isInteger(options.maxCells) || options.maxCells < 1)) {
    throw new TypeError('maxCells must be an integer >= 1');
  }
  const stopRules: TrialStopRules = { ...DEFAULT_TRIAL_STOP_RULES, ...options.stopRules };
  if (!Number.isInteger(stopRules.minImpressionsPerCell) || stopRules.minImpressionsPerCell < 1) {
    throw new TypeError('stopRules.minImpressionsPerCell must be an integer >= 1');
  }
  if (stopRules.skipRateCeiling <= 0 || stopRules.skipRateCeiling > 1) {
    throw new TypeError('stopRules.skipRateCeiling must be in (0, 1]');
  }
  if (stopRules.futilityMarginPp < 0) throw new TypeError('stopRules.futilityMarginPp must be >= 0');

  const perCell: Record<QuotaLaneName, number> = { ...DEFAULT_QUOTA_PER_GENERATION, ...options.quotaPerCell };
  const budget = options.quotaBudgetCalls ?? null;

  // Run order: replicate-major, niche by niche, variant order rotated by
  // niche index so the anchor is not always first (order-effect spread;
  // a planning heuristic, not randomisation — there is no RNG here).
  interface RawCell { variant: HookVariant; niche: string; replicate: number }
  const raw: RawCell[] = [];
  for (let r = 1; r <= replicates; r++) {
    cleanNiches.forEach((niche, nicheIndex) => {
      const rotated = variants.map((_, i) => variants[(i + nicheIndex) % variants.length]);
      for (const variant of rotated) raw.push({ variant, niche, replicate: r });
    });
  }
  const droppedByMaxCells = options.maxCells === undefined ? 0 : Math.max(0, raw.length - options.maxCells);
  const kept = options.maxCells === undefined ? raw : raw.slice(0, options.maxCells);

  let cumulative = 0;
  let plannedCalls = 0;
  let overBudgetCalls = 0;
  const cells: TrialCell[] = kept.map(({ variant, niche, replicate }, i) => {
    const blockers = gateBlockers({
      id: variant.id, title: variant.label,
      approvalStatus: variant.approvalStatus, licenceStatus: variant.licenceStatus,
    });
    const estimate = variant.quotaOverride
      ? quota(variant.quotaOverride, 'caller-supplied per-variant quota override (planning estimate)')
      : quota(perCell, 'planning default per trial cell (uncalibrated)');
    let status: TrialCellStatus;
    if (blockers.length > 0) {
      status = 'blocked-gates';
    } else if (budget !== null && cumulative + estimate.total > budget) {
      status = 'over-budget';
      overBudgetCalls += estimate.total;
      cumulative += estimate.total;
    } else {
      status = 'planned';
      plannedCalls += estimate.total;
      cumulative += estimate.total;
    }
    return {
      cellId: `${variant.id}__${niche.trim().toLowerCase().replace(/\s+/g, '-')}__r${replicate}`,
      hookVariantId: variant.id,
      niche,
      replicate,
      isAnchor: variant.id === options.anchorVariantId,
      runOrder: i + 1,
      status,
      blockers,
      quotaEstimate: estimate,
      cumulativeQuotaCalls: cumulative,
      manualSteps: [
        'Confirm this exact variant cut is human-approved and licence-cleared',
        'Post manually on the platform (trial/draft feature if available); never auto-post',
        'Wait for the agreed measurement window, then read platform analytics',
        'Record impressions, stayed-past-3s and skips as counts in the result schema',
      ].map((step) => ({ step, owner: 'human' as const, done: false as const })),
      autoPost: false as const,
    };
  });

  return {
    version: BATCH25_VERSION,
    anchorVariantId: options.anchorVariantId,
    niches: cleanNiches,
    cells,
    droppedByMaxCells,
    quota: {
      budgetCalls: budget,
      plannedCalls,
      overBudgetCalls,
      remainingCalls: budget === null ? null : budget - plannedCalls,
      fitsBudget: budget === null ? null : overBudgetCalls === 0,
      basis: 'sum of per-cell planning estimates for runnable cells; blocked cells consume 0 (uncalibrated)',
    },
    stopRules,
    resultSchema: TRIAL_RESULT_SCHEMA,
    manualPostingNote: MANUAL_POSTING_NOTE,
    disclosure: UNCALIBRATED_DISCLOSURE,
  };
}

/** Validate one recorded result; returns human-readable errors (empty = valid). */
export function validateTrialResult(result: TrialResult, plan?: TrialPlan): string[] {
  const errors: string[] = [];
  if (!result || typeof result !== 'object') return ['result must be an object'];
  if (!result.cellId) errors.push('cellId is required');
  if (plan && result.cellId) {
    const cell = plan.cells.find((c) => c.cellId === result.cellId);
    if (!cell) errors.push(`unknown cellId: ${result.cellId}`);
    else if (cell.status !== 'planned') errors.push(`cell ${result.cellId} is ${cell.status} and must not be run/recorded`);
  }
  if (!result.postedAtISO || Number.isNaN(Date.parse(result.postedAtISO))) {
    errors.push('postedAtISO must be a parseable ISO timestamp');
  }
  if (!result.platform?.trim()) errors.push('platform is required');
  if (!result.recordedBy?.trim()) errors.push('recordedBy is required');
  const count = (name: string, v: number | undefined, required: boolean) => {
    if (v === undefined) {
      if (required) errors.push(`${name} is required`);
      return;
    }
    if (!Number.isInteger(v) || v < 0) errors.push(`${name} must be an integer >= 0`);
  };
  count('impressions', result.impressions, true);
  count('stayedPast3s', result.stayedPast3s, true);
  count('skippedBefore3s', result.skippedBefore3s, false);
  count('saves', result.saves, false);
  count('shares', result.shares, false);
  count('comments', result.comments, false);
  count('quotaCallsActual', result.quotaCallsActual, true);
  if (Number.isInteger(result.impressions) && Number.isInteger(result.stayedPast3s)
      && result.stayedPast3s > result.impressions) {
    errors.push('stayedPast3s cannot exceed impressions');
  }
  if (Number.isInteger(result.impressions) && Number.isInteger(result.stayedPast3s)
      && result.skippedBefore3s !== undefined && Number.isInteger(result.skippedBefore3s)
      && result.stayedPast3s + result.skippedBefore3s > result.impressions) {
    errors.push('stayedPast3s + skippedBefore3s cannot exceed impressions');
  }
  if (result.postedUrl !== undefined && !/^https:\/\//.test(result.postedUrl)) {
    errors.push('postedUrl must be an https URL when supplied');
  }
  return errors;
}

export interface TrialLedger {
  planVersion: string;
  results: TrialResult[];
  quotaCallsSpent: number;
  disclosure: string;
}

/**
 * Append a validated result, returning a new ledger (input untouched).
 * Duplicate cell results and invalid records throw — a cell is measured once.
 */
export function recordTrialResult(plan: TrialPlan, ledger: TrialLedger | null, result: TrialResult): TrialLedger {
  const errors = validateTrialResult(result, plan);
  if (errors.length > 0) throw new TypeError(`invalid trial result: ${errors.join('; ')}`);
  const prior = ledger?.results ?? [];
  if (prior.some((r) => r.cellId === result.cellId)) {
    throw new TypeError(`duplicate result for cell ${result.cellId}: each cell is recorded once`);
  }
  const results = [...prior, { ...result }];
  return {
    planVersion: plan.version,
    results,
    quotaCallsSpent: results.reduce((sum, r) => sum + r.quotaCallsActual, 0),
    disclosure: UNCALIBRATED_DISCLOSURE,
  };
}

export interface VariantComparison {
  hookVariantId: string;
  isAnchor: boolean;
  cellsRecorded: number;
  impressions: number;
  stayedPast3s: number;
  /** stayedPast3s / impressions, null when no impressions recorded. */
  stayedRate: number | null;
  /** Percentage-point difference vs the anchor (null for anchor / no data). */
  deltaVsAnchorPp: number | null;
  verdict: 'anchor' | 'ahead-of-anchor' | 'behind-anchor' | 'inconclusive' | 'insufficient-data';
  note: string;
}

export interface TrialComparison {
  anchorVariantId: string;
  minImpressionsPerCell: number;
  variants: VariantComparison[];
  disclosure: string;
}

/**
 * Pool recorded cells per variant and compare stayed-past-3s rate vs anchor.
 * A rough two-proportion noise band (±1.96 SE) decides 'inconclusive'; this
 * is a guard against over-reading small samples, not a significance claim.
 */
export function compareTrialToAnchor(plan: TrialPlan, results: TrialResult[]): TrialComparison {
  const cellById = new Map(plan.cells.map((c) => [c.cellId, c]));
  const pooled = new Map<string, { cells: number; impressions: number; stayed: number }>();
  for (const cell of plan.cells) {
    if (!pooled.has(cell.hookVariantId)) pooled.set(cell.hookVariantId, { cells: 0, impressions: 0, stayed: 0 });
  }
  for (const r of results) {
    const cell = cellById.get(r.cellId);
    if (!cell) throw new TypeError(`result references unknown cellId: ${r.cellId}`);
    const agg = pooled.get(cell.hookVariantId)!;
    agg.cells += 1;
    agg.impressions += r.impressions;
    agg.stayed += r.stayedPast3s;
  }
  const min = plan.stopRules.minImpressionsPerCell;
  const anchor = pooled.get(plan.anchorVariantId)!;
  const anchorRate = anchor.impressions > 0 ? anchor.stayed / anchor.impressions : null;
  const anchorEnough = anchor.impressions >= min && anchorRate !== null;

  const variants: VariantComparison[] = [...pooled.entries()].map(([hookVariantId, agg]) => {
    const isAnchor = hookVariantId === plan.anchorVariantId;
    const stayedRate = agg.impressions > 0 ? agg.stayed / agg.impressions : null;
    const base = {
      hookVariantId, isAnchor, cellsRecorded: agg.cells,
      impressions: agg.impressions, stayedPast3s: agg.stayed, stayedRate,
    };
    if (isAnchor) {
      return {
        ...base, deltaVsAnchorPp: null,
        verdict: 'anchor' as const,
        note: anchorEnough ? 'anchor baseline at/above minimum sample' : 'anchor below minimum sample: comparisons stay insufficient-data',
      };
    }
    if (!anchorEnough || stayedRate === null || agg.impressions < min || anchorRate === null) {
      return {
        ...base,
        deltaVsAnchorPp: stayedRate !== null && anchorRate !== null ? (stayedRate - anchorRate) * 100 : null,
        verdict: 'insufficient-data' as const,
        note: `needs >= ${min} pooled impressions for both variant and anchor before any verdict (uncalibrated planning default)`,
      };
    }
    const deltaPp = (stayedRate - anchorRate) * 100;
    const se = Math.sqrt(
      (stayedRate * (1 - stayedRate)) / agg.impressions
      + (anchorRate * (1 - anchorRate)) / anchor.impressions,
    );
    const bandPp = 1.96 * se * 100;
    const verdict = Math.abs(deltaPp) <= bandPp
      ? 'inconclusive' as const
      : deltaPp > 0 ? 'ahead-of-anchor' as const : 'behind-anchor' as const;
    return {
      ...base, deltaVsAnchorPp: deltaPp, verdict,
      note: `rough noise band ±${bandPp.toFixed(1)}pp (two-proportion SE); not a significance claim, niches pooled`,
    };
  });

  return { anchorVariantId: plan.anchorVariantId, minImpressionsPerCell: min, variants, disclosure: UNCALIBRATED_DISCLOSURE };
}

export interface StopEvaluation {
  decision: 'stop' | 'continue';
  reasons: string[];
  cellsRecorded: number;
  cellsPlanned: number;
  quotaCallsSpent: number;
  disclosure: string;
}

/** Apply the plan's stop rules to recorded results so far. Pure; no clock. */
export function evaluateTrialStopRules(plan: TrialPlan, results: TrialResult[]): StopEvaluation {
  const rules = plan.stopRules;
  const reasons: string[] = [];
  const plannedCells = plan.cells.filter((c) => c.status === 'planned');
  const quotaCallsSpent = results.reduce((sum, r) => sum + r.quotaCallsActual, 0);
  const quotaCap = rules.maxQuotaCalls ?? plan.quota.budgetCalls;

  if (quotaCap !== null && quotaCallsSpent >= quotaCap) {
    reasons.push(`quota-cap-reached: ${quotaCallsSpent} recorded calls >= cap ${quotaCap}`);
  }
  if (plannedCells.length > 0 && results.length >= plannedCells.length) {
    reasons.push('all-planned-cells-recorded');
  }
  for (const r of results) {
    if (r.impressions >= rules.minImpressionsPerCell && r.skippedBefore3s !== undefined
        && r.skippedBefore3s / r.impressions > rules.skipRateCeiling) {
      reasons.push(`skip-rate-ceiling: cell ${r.cellId} skip rate ${(r.skippedBefore3s / r.impressions).toFixed(2)} > ${rules.skipRateCeiling}`);
    }
  }
  const comparison = compareTrialToAnchor(plan, results);
  const challengers = comparison.variants.filter((v) => !v.isAnchor);
  if (challengers.length > 0
      && challengers.every((v) => v.deltaVsAnchorPp !== null && v.verdict !== 'insufficient-data')
      && challengers.every((v) => (v.deltaVsAnchorPp ?? 0) <= -rules.futilityMarginPp)) {
    reasons.push(`futility: every challenger trails the anchor by >= ${rules.futilityMarginPp}pp at minimum sample`);
  }

  return {
    decision: reasons.length > 0 ? 'stop' : 'continue',
    reasons: reasons.length > 0 ? reasons : ['no stop rule triggered; keep recording planned cells'],
    cellsRecorded: results.length,
    cellsPlanned: plannedCells.length,
    quotaCallsSpent,
    disclosure: UNCALIBRATED_DISCLOSURE,
  };
}

/* ------------------------------------------------------------------ */
/* 3. Trial-result persistence (batch 27C)                              */
/* ------------------------------------------------------------------ */

/**
 * Batch 27C — persisted first-3s trial records.
 *
 * Until now recorded results lived in the CalendarTrialPanel session
 * only. A PersistedTrialRecord is the durable snapshot saved on the
 * workspace record (server/store.ts trial slice): the plan cells the
 * results belong to (id/variant/niche/status — enough to recompute
 * comparison + stop rules exactly), the stop rules, and the validated
 * results themselves. Nothing is invented: a record can only be built
 * from a real plan + results that pass validateTrialResult against
 * that plan, loading re-validates every result against the persisted
 * cells and drops anything corrupt/duplicate/unknown, and quota spend
 * is recomputed from the results, never trusted from storage.
 * Persisting changes nothing about approval or posting: cells were
 * planned fail-closed on approval+licence, posting stays manual, and
 * a saved record approves and posts nothing.
 */
export const PERSISTED_TRIAL_RECORD_VERSION = 'batch27-trial-record-1';
export const MAX_PERSISTED_TRIAL_RECORDS = 20;
export const MAX_PERSISTED_TRIAL_CELLS = 200;
export const MAX_PERSISTED_TRIAL_RESULTS = 200;

export interface PersistedTrialCell {
  cellId: string;
  hookVariantId: string;
  niche: string;
  replicate: number;
  isAnchor: boolean;
  status: TrialCellStatus;
}

export interface PersistedTrialRecord {
  version: typeof PERSISTED_TRIAL_RECORD_VERSION;
  /** Caller-supplied stable id; re-saving the same id is a no-op dedupe. */
  id: string;
  savedAtISO: string;
  planVersion: string;
  anchorVariantId: string;
  niches: string[];
  cells: PersistedTrialCell[];
  stopRules: TrialStopRules;
  quotaBudgetCalls: number | null;
  results: TrialResult[];
  /** Recomputed from results on build and on load; never trusted. */
  quotaCallsSpent: number;
  disclosure: string;
  manualPostingNote: string;
  autoPost: false;
}

const cleanTrialText = (v: unknown, max = 200): string =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

/**
 * Build a persistable record from a live plan + session ledger.
 * Throws on any invalid/duplicate/unknown-cell result or an empty
 * ledger — an empty trial is not persisted as if it measured
 * something, and no result is back-filled.
 */
export function buildPersistedTrialRecord(params: {
  id: string;
  savedAtISO: string;
  plan: TrialPlan;
  results: TrialResult[];
}): PersistedTrialRecord {
  const id = cleanTrialText(params.id, 120);
  if (!id) throw new TypeError('persisted trial record needs a non-empty id');
  if (!params.savedAtISO || Number.isNaN(Date.parse(params.savedAtISO))) {
    throw new TypeError('savedAtISO must be a parseable ISO timestamp');
  }
  if (!params.results || params.results.length === 0) {
    throw new TypeError('no trial results to persist: record a posted cell first');
  }
  if (params.results.length > MAX_PERSISTED_TRIAL_RESULTS) {
    throw new TypeError(`too many trial results to persist (max ${MAX_PERSISTED_TRIAL_RESULTS})`);
  }
  const seen = new Set<string>();
  for (const result of params.results) {
    const errors = validateTrialResult(result, params.plan);
    if (errors.length > 0) {
      throw new TypeError(`invalid trial result for ${result?.cellId ?? 'unknown cell'}: ${errors.join('; ')}`);
    }
    if (seen.has(result.cellId)) {
      throw new TypeError(`duplicate result for cell ${result.cellId}: each cell is recorded once`);
    }
    seen.add(result.cellId);
  }
  const results = params.results.map((r) => ({ ...r }));
  return {
    version: PERSISTED_TRIAL_RECORD_VERSION,
    id,
    savedAtISO: params.savedAtISO,
    planVersion: params.plan.version,
    anchorVariantId: params.plan.anchorVariantId,
    niches: [...params.plan.niches],
    cells: params.plan.cells.slice(0, MAX_PERSISTED_TRIAL_CELLS).map((c) => ({
      cellId: c.cellId,
      hookVariantId: c.hookVariantId,
      niche: c.niche,
      replicate: c.replicate,
      isAnchor: c.isAnchor,
      status: c.status,
    })),
    stopRules: { ...params.plan.stopRules },
    quotaBudgetCalls: params.plan.quota.budgetCalls,
    results,
    quotaCallsSpent: results.reduce((sum, r) => sum + r.quotaCallsActual, 0),
    disclosure: UNCALIBRATED_DISCLOSURE,
    manualPostingNote: MANUAL_POSTING_NOTE,
    autoPost: false,
  };
}

/** Minimal plan shape validate/compare/stop need, from a persisted record. */
function planStubFromRecord(record: {
  anchorVariantId: string;
  cells: PersistedTrialCell[];
  stopRules: TrialStopRules;
  quotaBudgetCalls: number | null;
  planVersion: string;
  niches: string[];
}): TrialPlan {
  return {
    version: record.planVersion,
    anchorVariantId: record.anchorVariantId,
    niches: record.niches,
    cells: record.cells.map((c, i) => ({
      cellId: c.cellId,
      hookVariantId: c.hookVariantId,
      niche: c.niche,
      replicate: c.replicate,
      isAnchor: c.isAnchor,
      runOrder: i + 1,
      status: c.status,
      blockers: [],
      quotaEstimate: zeroQuota('persisted trial record: quota estimate not stored'),
      cumulativeQuotaCalls: 0,
      manualSteps: [],
      autoPost: false as const,
    })),
    droppedByMaxCells: 0,
    quota: {
      budgetCalls: record.quotaBudgetCalls,
      plannedCalls: 0,
      overBudgetCalls: 0,
      remainingCalls: null,
      fitsBudget: null,
      basis: 'persisted trial record: only the budget cap is stored',
    },
    stopRules: record.stopRules,
    resultSchema: TRIAL_RESULT_SCHEMA,
    manualPostingNote: MANUAL_POSTING_NOTE,
    disclosure: UNCALIBRATED_DISCLOSURE,
  };
}

function sanitizeTrialResult(raw: unknown): TrialResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const count = (v: unknown): number | undefined =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1_000_000_000 ? v : undefined;
  const result: TrialResult = {
    cellId: cleanTrialText(r.cellId, 200),
    postedAtISO: typeof r.postedAtISO === 'string' ? r.postedAtISO : '',
    platform: cleanTrialText(r.platform, 80),
    impressions: count(r.impressions) as number,
    stayedPast3s: count(r.stayedPast3s) as number,
    skippedBefore3s: count(r.skippedBefore3s),
    saves: count(r.saves),
    shares: count(r.shares),
    comments: count(r.comments),
    quotaCallsActual: count(r.quotaCallsActual) as number,
    recordedBy: cleanTrialText(r.recordedBy, 120),
    postedUrl:
      typeof r.postedUrl === 'string' && /^https:\/\//.test(r.postedUrl) && r.postedUrl.length <= 500
        ? r.postedUrl
        : undefined,
    notes: cleanTrialText(r.notes, 500) || undefined,
  };
  // Required counts that failed to clean stay undefined here and are
  // caught by validateTrialResult in the caller (dropped, not fixed).
  // Optional fields left undefined are omitted so a JSON round-trip
  // through storage is lossless.
  for (const key of ['skippedBefore3s', 'saves', 'shares', 'comments', 'postedUrl', 'notes'] as const) {
    if (result[key] === undefined) delete result[key];
  }
  return result;
}

/**
 * Sanitise one persisted record read back from storage. Returns null
 * when the record itself is unverifiable (wrong version, no id/date,
 * no usable cells, anchor not among cells, or no result survives
 * re-validation). Corrupt/duplicate/unknown-cell results are dropped
 * individually; surviving results are exactly what was recorded —
 * never repaired into different counts.
 */
export function sanitizePersistedTrialRecord(raw: unknown): PersistedTrialRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== PERSISTED_TRIAL_RECORD_VERSION) return null;
  const id = cleanTrialText(r.id, 120);
  const savedAtISO =
    typeof r.savedAtISO === 'string' && !Number.isNaN(Date.parse(r.savedAtISO)) ? r.savedAtISO : '';
  const anchorVariantId = cleanTrialText(r.anchorVariantId, 200);
  if (!id || !savedAtISO || !anchorVariantId) return null;

  const cells: PersistedTrialCell[] = [];
  const seenCells = new Set<string>();
  if (Array.isArray(r.cells)) {
    for (const rawCell of r.cells.slice(0, MAX_PERSISTED_TRIAL_CELLS)) {
      if (!rawCell || typeof rawCell !== 'object') continue;
      const c = rawCell as Record<string, unknown>;
      const cellId = cleanTrialText(c.cellId, 200);
      const hookVariantId = cleanTrialText(c.hookVariantId, 200);
      const status = (['planned', 'blocked-gates', 'over-budget'] as const).includes(
        c.status as TrialCellStatus,
      )
        ? (c.status as TrialCellStatus)
        : null;
      if (!cellId || !hookVariantId || !status || seenCells.has(cellId)) continue;
      seenCells.add(cellId);
      cells.push({
        cellId,
        hookVariantId,
        niche: cleanTrialText(c.niche, 120),
        replicate:
          typeof c.replicate === 'number' && Number.isInteger(c.replicate) && c.replicate >= 1
            ? c.replicate
            : 1,
        isAnchor: hookVariantId === anchorVariantId,
        status,
      });
    }
  }
  if (cells.length === 0 || !cells.some((c) => c.hookVariantId === anchorVariantId)) return null;

  const rawRules = (r.stopRules ?? {}) as Record<string, unknown>;
  const stopRules: TrialStopRules = {
    minImpressionsPerCell:
      typeof rawRules.minImpressionsPerCell === 'number' &&
      Number.isInteger(rawRules.minImpressionsPerCell) &&
      rawRules.minImpressionsPerCell >= 1
        ? rawRules.minImpressionsPerCell
        : DEFAULT_TRIAL_STOP_RULES.minImpressionsPerCell,
    maxQuotaCalls:
      typeof rawRules.maxQuotaCalls === 'number' &&
      Number.isFinite(rawRules.maxQuotaCalls) &&
      rawRules.maxQuotaCalls >= 0
        ? rawRules.maxQuotaCalls
        : null,
    futilityMarginPp:
      typeof rawRules.futilityMarginPp === 'number' &&
      Number.isFinite(rawRules.futilityMarginPp) &&
      rawRules.futilityMarginPp >= 0
        ? rawRules.futilityMarginPp
        : DEFAULT_TRIAL_STOP_RULES.futilityMarginPp,
    skipRateCeiling:
      typeof rawRules.skipRateCeiling === 'number' &&
      rawRules.skipRateCeiling > 0 &&
      rawRules.skipRateCeiling <= 1
        ? rawRules.skipRateCeiling
        : DEFAULT_TRIAL_STOP_RULES.skipRateCeiling,
  };
  const quotaBudgetCalls =
    typeof r.quotaBudgetCalls === 'number' &&
    Number.isFinite(r.quotaBudgetCalls) &&
    r.quotaBudgetCalls >= 0
      ? r.quotaBudgetCalls
      : null;
  const niches = Array.isArray(r.niches)
    ? [...new Set(r.niches.map((n) => cleanTrialText(n, 120)).filter(Boolean))].slice(0, 50)
    : [];
  const planVersion = cleanTrialText(r.planVersion, 80) || BATCH25_VERSION;

  const stub = planStubFromRecord({ anchorVariantId, cells, stopRules, quotaBudgetCalls, planVersion, niches });
  const results: TrialResult[] = [];
  const seenResults = new Set<string>();
  if (Array.isArray(r.results)) {
    for (const rawResult of r.results.slice(0, MAX_PERSISTED_TRIAL_RESULTS)) {
      const result = sanitizeTrialResult(rawResult);
      if (!result || seenResults.has(result.cellId)) continue;
      if (validateTrialResult(result, stub).length > 0) continue;
      seenResults.add(result.cellId);
      results.push(result);
    }
  }
  if (results.length === 0) return null;

  return {
    version: PERSISTED_TRIAL_RECORD_VERSION,
    id,
    savedAtISO,
    planVersion,
    anchorVariantId,
    niches,
    cells,
    stopRules,
    quotaBudgetCalls,
    results,
    quotaCallsSpent: results.reduce((sum, x) => sum + x.quotaCallsActual, 0),
    disclosure: UNCALIBRATED_DISCLOSURE,
    manualPostingNote: MANUAL_POSTING_NOTE,
    autoPost: false,
  };
}

/** Sanitise the stored list; newest last, capped, ids deduped (first wins). */
export function sanitizePersistedTrialRecords(raw: unknown): PersistedTrialRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: PersistedTrialRecord[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const record = sanitizePersistedTrialRecord(item);
    if (!record || seen.has(record.id)) continue;
    seen.add(record.id);
    out.push(record);
  }
  return out.slice(-MAX_PERSISTED_TRIAL_RECORDS);
}

/**
 * Append a record to the stored list (pure; input untouched).
 * Re-saving an existing id returns the list unchanged with
 * `deduped: true` — the first saved snapshot stands, results are
 * never silently overwritten. Over-cap lists drop the oldest record.
 */
export function appendPersistedTrialRecord(
  existing: PersistedTrialRecord[],
  record: PersistedTrialRecord,
): { records: PersistedTrialRecord[]; deduped: boolean; droppedOldest: boolean } {
  const cleanExisting = sanitizePersistedTrialRecords(existing);
  if (cleanExisting.some((r) => r.id === record.id)) {
    return { records: cleanExisting, deduped: true, droppedOldest: false };
  }
  const next = [...cleanExisting, record];
  return {
    records: next.slice(-MAX_PERSISTED_TRIAL_RECORDS),
    deduped: false,
    droppedOldest: next.length > MAX_PERSISTED_TRIAL_RECORDS,
  };
}

/** Recompute comparison + stop evaluation from a persisted record. */
export function summarizePersistedTrialRecord(record: PersistedTrialRecord): {
  comparison: TrialComparison;
  stop: StopEvaluation;
} {
  const stub = planStubFromRecord(record);
  return {
    comparison: compareTrialToAnchor(stub, record.results),
    stop: evaluateTrialStopRules(stub, record.results),
  };
}
