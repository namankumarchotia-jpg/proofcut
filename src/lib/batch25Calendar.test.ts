import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addDaysToDateKey, appendPersistedTrialRecord, buildPersistedTrialRecord,
  compareTrialToAnchor, diffDateKeys, evaluateTrialStopRules,
  planBatchCalendar, planFirst3sTrial, recordTrialResult,
  sanitizePersistedTrialRecord, sanitizePersistedTrialRecords,
  summarizePersistedTrialRecord, validateTrialResult,
  weekdayOfDateKey, zonedLocalToUtcISO,
  type CalendarReel, type HookVariant, type TrialResult,
} from './batch25Calendar';

// Batch 25A — dry fixtures only; no network/quota/publish, no clock reads.

const reel = (over: Partial<CalendarReel> & { id: string }): CalendarReel => ({
  title: over.id,
  approvalStatus: 'approved',
  licenceStatus: 'cleared',
  generationState: 'already-generated',
  ...over,
});
const baseOpts = { startDateKey: '2026-12-15', timeZone: 'Asia/Kolkata' };

describe('date helpers (timezone-aware, passed in)', () => {
  it('adds days across month/year boundaries and diffs', () => {
    assert.equal(addDaysToDateKey('2026-12-31', 1), '2027-01-01');
    assert.equal(addDaysToDateKey('2026-03-01', -1), '2026-02-28');
    assert.equal(diffDateKeys('2026-12-15', '2026-12-18'), 3);
    assert.equal(diffDateKeys('2026-12-18', '2026-12-15'), -3);
  });
  it('weekday of a calendar date', () => {
    assert.equal(weekdayOfDateKey('2026-12-15'), 2); // Tuesday
    assert.equal(weekdayOfDateKey('2026-12-20'), 0); // Sunday
  });
  it('converts IST wall time to UTC', () => {
    assert.equal(zonedLocalToUtcISO('2026-12-15', '19:00', 'Asia/Kolkata'), '2026-12-15T13:30:00.000Z');
  });
  it('handles DST zones (EST vs EDT)', () => {
    assert.equal(zonedLocalToUtcISO('2026-01-15', '19:00', 'America/New_York'), '2026-01-16T00:00:00.000Z');
    assert.equal(zonedLocalToUtcISO('2026-07-15', '19:00', 'America/New_York'), '2026-07-15T23:00:00.000Z');
  });
  it('rejects invalid dates, times and zones', () => {
    assert.throws(() => addDaysToDateKey('2026-02-30', 1), /not a real calendar date/);
    assert.throws(() => zonedLocalToUtcISO('2026-12-15', '25:00', 'Asia/Kolkata'), /HH:MM/);
    assert.throws(() => zonedLocalToUtcISO('2026-12-15', '19:00', 'Mars/Olympus'), /unknown IANA/);
  });
});

describe('calendar planner: gates', () => {
  it('approved + cleared is ready; entries are manual-post only', () => {
    const plan = planBatchCalendar([reel({ id: 'a', topicKey: 'rent' })], baseOpts);
    assert.equal(plan.entries.length, 1);
    assert.equal(plan.entries[0].readiness, 'ready');
    assert.deepEqual(plan.entries[0].blockers, []);
    assert.equal(plan.entries[0].autoPost, false);
    assert.ok(plan.entries[0].manualPostingSteps.every((s) => s.owner === 'human' && s.done === false));
    assert.ok(plan.entries[0].manualPostingSteps.some((s) => /press post yourself/.test(s.step)));
    assert.match(plan.manualPostingNote, /never auto-posts/);
  });
  it('pending approval is scheduled tentative, never ready', () => {
    const plan = planBatchCalendar([reel({ id: 'a', approvalStatus: 'pending' })], baseOpts);
    assert.equal(plan.entries[0].readiness, 'tentative-blocked');
    assert.ok(plan.entries[0].blockers.some((b) => b.startsWith('approval-pending')));
    assert.ok(plan.entries[0].manualPostingSteps.some((s) => /Obtain and record human approval/.test(s.step)));
  });
  it('unknown licence is scheduled tentative, never ready', () => {
    const plan = planBatchCalendar([reel({ id: 'a', licenceStatus: 'unknown' })], baseOpts);
    assert.equal(plan.entries[0].readiness, 'tentative-blocked');
    assert.ok(plan.entries[0].blockers.some((b) => b.startsWith('licence-unknown')));
  });
  it('changes-requested + pending licence collects both blockers', () => {
    const plan = planBatchCalendar(
      [reel({ id: 'a', approvalStatus: 'changes-requested', licenceStatus: 'pending' })], baseOpts);
    assert.equal(plan.entries[0].blockers.length, 2);
    assert.equal(plan.summary.tentativeBlocked, 1);
    assert.equal(plan.summary.ready, 0);
  });
  it('rejected approval and blocked/expired licence are never scheduled', () => {
    const plan = planBatchCalendar([
      reel({ id: 'rej', approvalStatus: 'rejected' }),
      reel({ id: 'blk', licenceStatus: 'blocked' }),
      reel({ id: 'exp', licenceStatus: 'expired' }),
      reel({ id: 'ok' }),
    ], baseOpts);
    assert.deepEqual(plan.entries.map((e) => e.reelId), ['ok']);
    assert.equal(plan.unscheduled.length, 3);
    assert.ok(plan.unscheduled.find((u) => u.reelId === 'rej')!.reasons[0].startsWith('approval-rejected'));
    assert.ok(plan.unscheduled.find((u) => u.reelId === 'exp')!.reasons[0].startsWith('licence-expired'));
  });
  it('duplicate reel id: second occurrence refused', () => {
    const plan = planBatchCalendar([reel({ id: 'a' }), reel({ id: 'a' })], baseOpts);
    assert.equal(plan.entries.length, 1);
    assert.ok(plan.unscheduled[0].reasons[0].startsWith('duplicate-reel-id'));
  });
});

describe('calendar planner: scheduling rules', () => {
  it('one slot per day by default, consecutive dates in the given zone', () => {
    const plan = planBatchCalendar(
      [reel({ id: 'a', topicKey: 'x' }), reel({ id: 'b', topicKey: 'y' }), reel({ id: 'c', topicKey: 'z' })],
      baseOpts);
    assert.deepEqual(plan.entries.map((e) => e.dateKey), ['2026-12-15', '2026-12-16', '2026-12-17']);
    assert.equal(plan.entries[0].localDateTime, '2026-12-15T19:00 Asia/Kolkata');
    assert.equal(plan.entries[0].utcISO, '2026-12-15T13:30:00.000Z');
    assert.equal(plan.endDateKey, '2026-12-28');
  });
  it('multiple posting times create same-day slots in time order', () => {
    const plan = planBatchCalendar(
      [reel({ id: 'a', topicKey: 'x' }), reel({ id: 'b', topicKey: 'y' })],
      { ...baseOpts, postingTimesLocal: ['19:00', '09:00'] });
    assert.deepEqual(plan.entries.map((e) => `${e.dateKey} ${e.timeLocal}`),
      ['2026-12-15 09:00', '2026-12-15 19:00']);
  });
  it('allowedWeekdays skips disallowed days (weekdays only)', () => {
    // 2026-12-18 is Friday; next weekday slot is Monday 2026-12-21.
    const plan = planBatchCalendar(
      [reel({ id: 'a', topicKey: 'x' }), reel({ id: 'b', topicKey: 'y' })],
      { ...baseOpts, startDateKey: '2026-12-18', allowedWeekdays: [1, 2, 3, 4, 5] });
    assert.deepEqual(plan.entries.map((e) => e.dateKey), ['2026-12-18', '2026-12-21']);
  });
  it('topic cooldown spaces same-topic reels, other topics fill the gap', () => {
    const plan = planBatchCalendar([
      reel({ id: 'a1', topicKey: 'Index Funds' }),
      reel({ id: 'a2', topicKey: 'index funds' }),
      reel({ id: 'b1', topicKey: 'rent' }),
    ], { ...baseOpts, topicCooldownDays: 3 });
    const byId = new Map(plan.entries.map((e) => [e.reelId, e.dateKey]));
    assert.equal(byId.get('a1'), '2026-12-15');
    assert.equal(byId.get('b1'), '2026-12-16');
    assert.equal(byId.get('a2'), '2026-12-18'); // >= 3 days after a1
  });
  it('cooldown 0 disables topic spacing; missing topic warns', () => {
    const plan = planBatchCalendar(
      [reel({ id: 'a', topicKey: 'x' }), reel({ id: 'b', topicKey: 'x' }), reel({ id: 'c' })],
      { ...baseOpts, topicCooldownDays: 0, postingTimesLocal: ['09:00', '13:00', '19:00'] });
    assert.ok(plan.entries.every((e) => e.dateKey === '2026-12-15'));
    assert.ok(plan.entries.find((e) => e.reelId === 'c')!.warnings.some((w) => w.startsWith('topic-key-missing')));
  });
  it('series order preserved even when input is shuffled and priority fights it', () => {
    const plan = planBatchCalendar([
      reel({ id: 'ep3', seriesId: 's', seriesIndex: 3, topicKey: 't3', priority: 99 }),
      reel({ id: 'ep1', seriesId: 's', seriesIndex: 1, topicKey: 't1' }),
      reel({ id: 'ep2', seriesId: 's', seriesIndex: 2, topicKey: 't2', priority: 50 }),
    ], baseOpts);
    assert.deepEqual(plan.entries.map((e) => e.reelId), ['ep1', 'ep2', 'ep3']);
    assert.deepEqual(plan.entries.map((e) => e.dateKey), ['2026-12-15', '2026-12-16', '2026-12-17']);
  });
  it('seriesMinGapDays 0 allows same-day episodes in slot order', () => {
    const plan = planBatchCalendar([
      reel({ id: 'ep2', seriesId: 's', seriesIndex: 2, topicKey: 't2' }),
      reel({ id: 'ep1', seriesId: 's', seriesIndex: 1, topicKey: 't1' }),
    ], { ...baseOpts, seriesMinGapDays: 0, postingTimesLocal: ['09:00', '19:00'] });
    assert.deepEqual(plan.entries.map((e) => `${e.reelId}@${e.timeLocal}`), ['ep1@09:00', 'ep2@19:00']);
  });
  it('unscheduled predecessor cascades to later episodes', () => {
    const plan = planBatchCalendar([
      reel({ id: 'ep1', seriesId: 's', seriesIndex: 1, approvalStatus: 'rejected' }),
      reel({ id: 'ep2', seriesId: 's', seriesIndex: 2 }),
    ], baseOpts);
    assert.equal(plan.entries.length, 0);
    assert.ok(plan.unscheduled.find((u) => u.reelId === 'ep2')!.reasons[0]
      .startsWith('series-predecessor-unscheduled'));
  });
  it('duplicate series index and missing series index are refused', () => {
    const plan = planBatchCalendar([
      reel({ id: 'a', seriesId: 's', seriesIndex: 1 }),
      reel({ id: 'b', seriesId: 's', seriesIndex: 1 }),
      reel({ id: 'c', seriesId: 's' }),
    ], baseOpts);
    assert.deepEqual(plan.entries.map((e) => e.reelId), ['a']);
    assert.ok(plan.unscheduled.find((u) => u.reelId === 'b')!.reasons[0].startsWith('duplicate-series-index'));
    assert.ok(plan.unscheduled.find((u) => u.reelId === 'c')!.reasons[0].startsWith('series-index-missing'));
  });
  it('earliest/latest windows honoured; impossible windows unscheduled with reasons', () => {
    const plan = planBatchCalendar([
      reel({ id: 'late', topicKey: 'x', earliestDateKey: '2026-12-20' }),
      reel({ id: 'past', topicKey: 'y', latestDateKey: '2026-12-01' }),
      reel({ id: 'far', topicKey: 'z', earliestDateKey: '2027-06-01' }),
    ], baseOpts);
    assert.equal(plan.entries.find((e) => e.reelId === 'late')!.dateKey, '2026-12-20');
    assert.ok(plan.unscheduled.find((u) => u.reelId === 'past')!.reasons.includes('latest-date-before-plan-start'));
    assert.ok(plan.unscheduled.find((u) => u.reelId === 'far')!.reasons.includes('earliest-date-after-horizon-end'));
  });
  it('horizon exhaustion leaves reels unscheduled, summary counts add up', () => {
    const plan = planBatchCalendar(
      [reel({ id: 'a', topicKey: 'x' }), reel({ id: 'b', topicKey: 'y' }), reel({ id: 'c', topicKey: 'z' })],
      { ...baseOpts, horizonDays: 2 });
    assert.equal(plan.summary.slotsAvailable, 2);
    assert.equal(plan.summary.slotsUsed, 2);
    assert.equal(plan.summary.unscheduled, 1);
    assert.ok(plan.unscheduled[0].reasons[0].startsWith('no-slot-in-horizon'));
  });
  it('higher priority schedules first among eligible reels', () => {
    const plan = planBatchCalendar(
      [reel({ id: 'low', topicKey: 'x', priority: 1 }), reel({ id: 'high', topicKey: 'y', priority: 5 })],
      baseOpts);
    assert.deepEqual(plan.entries.map((e) => e.reelId), ['high', 'low']);
  });
  it('invalid options throw instead of planning garbage', () => {
    assert.throws(() => planBatchCalendar([], { ...baseOpts, startDateKey: '15-12-2026' }), /YYYY-MM-DD/);
    assert.throws(() => planBatchCalendar([], { ...baseOpts, timeZone: 'Nowhere' }), /unknown IANA/);
    assert.throws(() => planBatchCalendar([], { ...baseOpts, horizonDays: 0 }), /horizonDays/);
    assert.throws(() => planBatchCalendar([], { ...baseOpts, postingTimesLocal: [] }), /at least one/);
    assert.throws(() => planBatchCalendar([], { ...baseOpts, allowedWeekdays: [7] }), /allowedWeekdays/);
    assert.throws(() => planBatchCalendar([], { ...baseOpts, topicCooldownDays: -1 }), /topicCooldownDays/);
  });
  it('empty batch plans cleanly', () => {
    const plan = planBatchCalendar([], baseOpts);
    assert.deepEqual(plan.entries, []);
    assert.equal(plan.quotaTotals.total, 0);
    assert.match(plan.disclosure, /Uncalibrated/);
  });
});

describe('calendar planner: quota estimates', () => {
  it('already-generated costs 0; needs-generation uses disclosed default 1+1', () => {
    const plan = planBatchCalendar([
      reel({ id: 'done', topicKey: 'x' }),
      reel({ id: 'todo', topicKey: 'y', generationState: 'needs-generation' }),
    ], baseOpts);
    const done = plan.entries.find((e) => e.reelId === 'done')!;
    const todo = plan.entries.find((e) => e.reelId === 'todo')!;
    assert.equal(done.quotaEstimate.total, 0);
    assert.equal(done.generationDueDateKey, null);
    assert.deepEqual(
      [todo.quotaEstimate.generation, todo.quotaEstimate.critique, todo.quotaEstimate.total], [1, 1, 2]);
    assert.match(todo.quotaEstimate.basis, /uncalibrated/);
    assert.equal(plan.quotaTotals.total, 2);
  });
  it('unknown generation state is counted, warned, never assumed free', () => {
    const plan = planBatchCalendar(
      [{ id: 'u', title: 'u', approvalStatus: 'approved', licenceStatus: 'cleared', topicKey: 'x' }], baseOpts);
    assert.equal(plan.entries[0].quotaEstimate.total, 2);
    assert.ok(plan.entries[0].warnings.some((w) => w.startsWith('generation-state-unknown')));
  });
  it('vision/tts flags add their lanes; per-reel override wins', () => {
    const plan = planBatchCalendar([
      reel({ id: 'v', topicKey: 'x', generationState: 'needs-generation', needsVision: true, needsTts: true }),
      reel({ id: 'o', topicKey: 'y', generationState: 'needs-regeneration', quotaOverride: { generation: 3 } }),
    ], baseOpts);
    const v = plan.entries.find((e) => e.reelId === 'v')!;
    assert.deepEqual([v.quotaEstimate.vision, v.quotaEstimate.tts, v.quotaEstimate.total], [1, 1, 4]);
    const o = plan.entries.find((e) => e.reelId === 'o')!;
    assert.equal(o.quotaEstimate.total, 3);
    assert.match(o.quotaEstimate.basis, /caller-supplied/);
  });
  it('generation due date = posting date minus lead; overdue lead warns; daily budget flags', () => {
    const plan = planBatchCalendar([
      reel({ id: 'a', topicKey: 'x', generationState: 'needs-generation' }),
      reel({ id: 'b', topicKey: 'y', generationState: 'needs-generation' }),
    ], { ...baseOpts, generationLeadDays: 2, dailyQuotaCallBudget: 3 });
    // a posts 15th (due 13th, before plan start), b posts 16th (due 14th).
    assert.equal(plan.entries[0].generationDueDateKey, '2026-12-13');
    assert.ok(plan.entries[0].warnings.some((w) => w.startsWith('generation-due-before-plan-start')));
    assert.deepEqual(plan.quotaByGenerationDueDate.map((d) => [d.dateKey, d.estimate.total, d.overDailyBudget]),
      [['2026-12-13', 2, false], ['2026-12-14', 2, false]]);
    const tight = planBatchCalendar([
      reel({ id: 'a', topicKey: 'x', generationState: 'needs-generation' }),
      reel({ id: 'b', topicKey: 'y', generationState: 'needs-generation' }),
    ], { ...baseOpts, generationLeadDays: 0, postingTimesLocal: ['09:00', '19:00'], dailyQuotaCallBudget: 3 });
    assert.equal(tight.quotaByGenerationDueDate[0].estimate.total, 4);
    assert.equal(tight.quotaByGenerationDueDate[0].overDailyBudget, true);
  });
});

/* ---------------- trial harness ---------------- */

const variant = (over: Partial<HookVariant> & { id: string }): HookVariant => ({
  label: over.id,
  hookDescription: `hook ${over.id}`,
  approvalStatus: 'approved',
  licenceStatus: 'cleared',
  ...over,
});
const trialPlan = () => planFirst3sTrial(
  [variant({ id: 'anchor' }), variant({ id: 'stake' }), variant({ id: 'question' })],
  ['finance', 'fitness'],
  { anchorVariantId: 'anchor', quotaBudgetCalls: 100 },
);
const result = (over: Partial<TrialResult> & { cellId: string }): TrialResult => ({
  postedAtISO: '2026-12-16T13:30:00.000Z',
  platform: 'instagram-trial',
  impressions: 1000,
  stayedPast3s: 500,
  skippedBefore3s: 450,
  quotaCallsActual: 2,
  recordedBy: 'operator',
  ...over,
});

describe('first-3s trial plan (dry)', () => {
  it('cells = variants x niches, anchor flagged, deterministic rotated order', () => {
    const plan = trialPlan();
    assert.equal(plan.cells.length, 6);
    assert.equal(plan.cells.filter((c) => c.isAnchor).length, 2);
    assert.deepEqual(plan.cells.map((c) => c.runOrder), [1, 2, 3, 4, 5, 6]);
    // finance: anchor first; fitness: rotation puts anchor second.
    assert.deepEqual(plan.cells.slice(0, 3).map((c) => c.hookVariantId), ['anchor', 'stake', 'question']);
    assert.deepEqual(plan.cells.slice(3).map((c) => c.hookVariantId), ['stake', 'question', 'anchor']);
    assert.ok(plan.cells.every((c) => c.autoPost === false && c.status === 'planned'));
    assert.match(plan.disclosure, /Uncalibrated/);
    assert.equal(plan.resultSchema.version, 'batch25-trial-result-1');
  });
  it('replicates multiply cells with distinct ids', () => {
    const plan = planFirst3sTrial([variant({ id: 'a' })], ['finance'],
      { anchorVariantId: 'a', replicatesPerCell: 3 });
    assert.deepEqual(plan.cells.map((c) => c.cellId),
      ['a__finance__r1', 'a__finance__r2', 'a__finance__r3']);
  });
  it('quota budget counting: over-budget cells marked, blocked cells consume 0', () => {
    const plan = planFirst3sTrial(
      [variant({ id: 'anchor' }), variant({ id: 'stake' }),
       variant({ id: 'blocked', licenceStatus: 'unknown' })],
      ['finance'],
      { anchorVariantId: 'anchor', quotaBudgetCalls: 3 }); // 2 calls/cell default
    const byId = new Map(plan.cells.map((c) => [c.hookVariantId, c]));
    assert.equal(byId.get('anchor')!.status, 'planned');
    assert.equal(byId.get('stake')!.status, 'over-budget');
    assert.equal(byId.get('blocked')!.status, 'blocked-gates');
    assert.ok(byId.get('blocked')!.blockers[0].startsWith('licence-unknown'));
    assert.equal(plan.quota.plannedCalls, 2);
    assert.equal(plan.quota.overBudgetCalls, 2);
    assert.equal(plan.quota.remainingCalls, 1);
    assert.equal(plan.quota.fitsBudget, false);
    assert.equal(byId.get('blocked')!.cumulativeQuotaCalls, 4);
  });
  it('no budget supplied: fitsBudget is null, never assumed', () => {
    const plan = planFirst3sTrial([variant({ id: 'a' })], ['finance'], { anchorVariantId: 'a' });
    assert.equal(plan.quota.budgetCalls, null);
    assert.equal(plan.quota.fitsBudget, null);
    assert.equal(plan.quota.plannedCalls, 2);
  });
  it('unapproved variant cells are blocked-gates', () => {
    const plan = planFirst3sTrial(
      [variant({ id: 'a' }), variant({ id: 'b', approvalStatus: 'pending' })],
      ['finance'], { anchorVariantId: 'a' });
    assert.equal(plan.cells.find((c) => c.hookVariantId === 'b')!.status, 'blocked-gates');
  });
  it('maxCells truncates and reports the drop', () => {
    const plan = planFirst3sTrial(
      [variant({ id: 'a' }), variant({ id: 'b' })], ['finance', 'fitness'],
      { anchorVariantId: 'a', maxCells: 3 });
    assert.equal(plan.cells.length, 3);
    assert.equal(plan.droppedByMaxCells, 1);
  });
  it('invalid trial inputs throw', () => {
    assert.throws(() => planFirst3sTrial([], ['f'], { anchorVariantId: 'a' }), /at least one hook variant/);
    assert.throws(() => planFirst3sTrial([variant({ id: 'a' })], [], { anchorVariantId: 'a' }), /at least one niche/);
    assert.throws(() => planFirst3sTrial([variant({ id: 'a' })], ['f'], { anchorVariantId: 'nope' }), /not one of the variants/);
    assert.throws(() => planFirst3sTrial([variant({ id: 'a' }), variant({ id: 'a' })], ['f'], { anchorVariantId: 'a' }), /duplicate variant/);
    assert.throws(() => planFirst3sTrial([variant({ id: 'a' })], ['f', 'f'], { anchorVariantId: 'a' }), /unique/);
  });
});

describe('trial result recording schema', () => {
  it('valid result passes; ledger appends immutably and sums quota', () => {
    const plan = trialPlan();
    const r1 = result({ cellId: plan.cells[0].cellId });
    assert.deepEqual(validateTrialResult(r1, plan), []);
    const ledger1 = recordTrialResult(plan, null, r1);
    const ledger2 = recordTrialResult(plan, ledger1, result({ cellId: plan.cells[1].cellId, quotaCallsActual: 3 }));
    assert.equal(ledger1.results.length, 1);
    assert.equal(ledger2.results.length, 2);
    assert.equal(ledger2.quotaCallsSpent, 5);
  });
  it('duplicate, unknown and blocked-cell results are refused', () => {
    const plan = trialPlan();
    const ledger = recordTrialResult(plan, null, result({ cellId: plan.cells[0].cellId }));
    assert.throws(() => recordTrialResult(plan, ledger, result({ cellId: plan.cells[0].cellId })), /duplicate result/);
    assert.ok(validateTrialResult(result({ cellId: 'nope__x__r1' }), plan)
      .some((e) => e.startsWith('unknown cellId')));
    const blockedPlan = planFirst3sTrial(
      [variant({ id: 'a' }), variant({ id: 'b', approvalStatus: 'pending' })],
      ['finance'], { anchorVariantId: 'a' });
    const blockedCell = blockedPlan.cells.find((c) => c.hookVariantId === 'b')!;
    assert.ok(validateTrialResult(result({ cellId: blockedCell.cellId }), blockedPlan)
      .some((e) => /must not be run/.test(e)));
  });
  it('count consistency and field validation', () => {
    const plan = trialPlan();
    const cellId = plan.cells[0].cellId;
    assert.ok(validateTrialResult(result({ cellId, stayedPast3s: 1001 }), plan)
      .some((e) => /cannot exceed impressions/.test(e)));
    assert.ok(validateTrialResult(result({ cellId, stayedPast3s: 600, skippedBefore3s: 500 }), plan)
      .some((e) => /stayedPast3s \+ skippedBefore3s/.test(e)));
    assert.ok(validateTrialResult(result({ cellId, impressions: -1 }), plan)
      .some((e) => /impressions must be/.test(e)));
    assert.ok(validateTrialResult(result({ cellId, impressions: 10.5 }), plan)
      .some((e) => /impressions must be/.test(e)));
    assert.ok(validateTrialResult(result({ cellId, postedAtISO: 'yesterday' }), plan)
      .some((e) => /postedAtISO/.test(e)));
    assert.ok(validateTrialResult(result({ cellId, platform: ' ', recordedBy: '' }), plan).length >= 2);
    assert.ok(validateTrialResult(result({ cellId, postedUrl: 'http://example.com/x' }), plan)
      .some((e) => /https/.test(e)));
    assert.deepEqual(validateTrialResult(result({ cellId, postedUrl: 'https://example.com/x' }), plan), []);
  });
});

describe('trial comparison vs anchor', () => {
  const cellsOf = (plan: ReturnType<typeof trialPlan>, variantId: string) =>
    plan.cells.filter((c) => c.hookVariantId === variantId);
  it('clear winner ahead, clear loser behind, pooled across niches', () => {
    const plan = trialPlan();
    const results: TrialResult[] = [
      ...cellsOf(plan, 'anchor').map((c) => result({ cellId: c.cellId, stayedPast3s: 500 })),
      ...cellsOf(plan, 'stake').map((c) => result({ cellId: c.cellId, stayedPast3s: 700, skippedBefore3s: 250 })),
      ...cellsOf(plan, 'question').map((c) => result({ cellId: c.cellId, stayedPast3s: 300, skippedBefore3s: 650 })),
    ];
    const cmp = compareTrialToAnchor(plan, results);
    const byId = new Map(cmp.variants.map((v) => [v.hookVariantId, v]));
    assert.equal(byId.get('anchor')!.verdict, 'anchor');
    assert.equal(byId.get('anchor')!.stayedRate, 0.5);
    assert.equal(byId.get('stake')!.verdict, 'ahead-of-anchor');
    assert.ok(Math.abs(byId.get('stake')!.deltaVsAnchorPp! - 20) < 1e-9);
    assert.equal(byId.get('question')!.verdict, 'behind-anchor');
    assert.match(cmp.disclosure, /Uncalibrated/);
  });
  it('small samples stay insufficient-data even with a big rate gap', () => {
    const plan = trialPlan();
    const results = [
      result({ cellId: cellsOf(plan, 'anchor')[0].cellId, impressions: 50, stayedPast3s: 10, skippedBefore3s: 40 }),
      result({ cellId: cellsOf(plan, 'stake')[0].cellId, impressions: 50, stayedPast3s: 45, skippedBefore3s: 5 }),
    ];
    const cmp = compareTrialToAnchor(plan, results);
    assert.equal(cmp.variants.find((v) => v.hookVariantId === 'stake')!.verdict, 'insufficient-data');
    assert.equal(cmp.variants.find((v) => v.hookVariantId === 'question')!.verdict, 'insufficient-data');
    assert.equal(cmp.variants.find((v) => v.hookVariantId === 'question')!.stayedRate, null);
  });
  it('near-identical rates at minimum sample are inconclusive, not a win', () => {
    const plan = trialPlan();
    const results: TrialResult[] = [
      ...cellsOf(plan, 'anchor').map((c) => result({ cellId: c.cellId, impressions: 200, stayedPast3s: 100, skippedBefore3s: 90 })),
      ...cellsOf(plan, 'stake').map((c) => result({ cellId: c.cellId, impressions: 200, stayedPast3s: 104, skippedBefore3s: 86 })),
    ];
    const cmp = compareTrialToAnchor(plan, results);
    assert.equal(cmp.variants.find((v) => v.hookVariantId === 'stake')!.verdict, 'inconclusive');
  });
  it('unknown cell in results throws', () => {
    assert.throws(() => compareTrialToAnchor(trialPlan(), [result({ cellId: 'ghost' })]), /unknown cellId/);
  });
});

describe('trial stop rules', () => {
  it('continues when nothing triggers', () => {
    const plan = trialPlan();
    const ev = evaluateTrialStopRules(plan, [result({ cellId: plan.cells[0].cellId })]);
    assert.equal(ev.decision, 'continue');
    assert.equal(ev.cellsPlanned, 6);
    assert.equal(ev.quotaCallsSpent, 2);
  });
  it('stops at quota cap (plan budget by default, explicit rule wins)', () => {
    const plan = planFirst3sTrial([variant({ id: 'a' }), variant({ id: 'b' })], ['finance'],
      { anchorVariantId: 'a', quotaBudgetCalls: 4 });
    const ev = evaluateTrialStopRules(plan, [
      result({ cellId: plan.cells[0].cellId, quotaCallsActual: 4 }),
    ]);
    assert.equal(ev.decision, 'stop');
    assert.ok(ev.reasons[0].startsWith('quota-cap-reached'));
  });
  it('stops when all planned cells recorded', () => {
    const plan = planFirst3sTrial([variant({ id: 'a' })], ['finance'], { anchorVariantId: 'a' });
    const ev = evaluateTrialStopRules(plan, [result({ cellId: plan.cells[0].cellId })]);
    assert.equal(ev.decision, 'stop');
    assert.ok(ev.reasons.includes('all-planned-cells-recorded'));
  });
  it('stops on skip-rate ceiling only at/above minimum sample', () => {
    const plan = trialPlan();
    const bad = result({ cellId: plan.cells[0].cellId, impressions: 1000, stayedPast3s: 50, skippedBefore3s: 950 });
    assert.ok(evaluateTrialStopRules(plan, [bad]).reasons.some((r) => r.startsWith('skip-rate-ceiling')));
    const tiny = result({ cellId: plan.cells[0].cellId, impressions: 20, stayedPast3s: 1, skippedBefore3s: 19 });
    assert.equal(evaluateTrialStopRules(plan, [tiny]).decision, 'continue');
  });
  it('stops for futility when every challenger trails by the margin', () => {
    const plan = trialPlan();
    const results: TrialResult[] = plan.cells.map((c) => result({
      cellId: c.cellId,
      stayedPast3s: c.isAnchor ? 700 : 400,
      skippedBefore3s: c.isAnchor ? 250 : 550,
    }));
    const ev = evaluateTrialStopRules(plan, results);
    assert.equal(ev.decision, 'stop');
    assert.ok(ev.reasons.some((r) => r.startsWith('futility')));
  });
  it('no futility stop while a challenger is still unmeasured', () => {
    const plan = trialPlan();
    const results: TrialResult[] = plan.cells
      .filter((c) => c.hookVariantId !== 'question')
      .map((c) => result({
        cellId: c.cellId,
        stayedPast3s: c.isAnchor ? 700 : 400,
        skippedBefore3s: c.isAnchor ? 250 : 550,
      }));
    const ev = evaluateTrialStopRules(plan, results);
    assert.ok(!ev.reasons.some((r) => r.startsWith('futility')));
  });
});

describe('batch27c trial-result persistence', () => {
  const savedAtISO = '2026-12-16T14:00:00.000Z';
  const buildRecord = () => {
    const plan = trialPlan();
    const results = [
      result({ cellId: plan.cells[0].cellId }),
      result({ cellId: plan.cells[1].cellId, stayedPast3s: 700, skippedBefore3s: 250, quotaCallsActual: 3 }),
    ];
    return { plan, results, record: buildPersistedTrialRecord({ id: 'trial-test-1', savedAtISO, plan, results }) };
  };

  it('builds a persistable record only from validated results; quota recomputed', () => {
    const { record } = buildRecord();
    assert.equal(record.version, 'batch27-trial-record-1');
    assert.equal(record.results.length, 2);
    assert.equal(record.quotaCallsSpent, 5);
    assert.equal(record.autoPost, false);
    assert.match(record.manualPostingNote, /Manual posting only/);
    // JSON round-trip through the load sanitiser is lossless.
    assert.deepEqual(sanitizePersistedTrialRecord(JSON.parse(JSON.stringify(record))), record);
  });

  it('refuses empty, invalid, duplicate and unknown-cell results — nothing invented', () => {
    const plan = trialPlan();
    assert.throws(
      () => buildPersistedTrialRecord({ id: 'x', savedAtISO, plan, results: [] }),
      /no trial results to persist/,
    );
    assert.throws(
      () => buildPersistedTrialRecord({
        id: 'x', savedAtISO, plan,
        results: [result({ cellId: plan.cells[0].cellId, stayedPast3s: 1001 })],
      }),
      /invalid trial result/,
    );
    assert.throws(
      () => buildPersistedTrialRecord({
        id: 'x', savedAtISO, plan,
        results: [result({ cellId: 'nope__finance__r1' })],
      }),
      /unknown cellId/,
    );
    const r = result({ cellId: plan.cells[0].cellId });
    assert.throws(
      () => buildPersistedTrialRecord({ id: 'x', savedAtISO, plan, results: [r, r] }),
      /duplicate result/,
    );
  });

  it('load sanitiser drops corrupt/duplicate/unknown results, keeps exact counts', () => {
    const { record } = buildRecord();
    const stored = JSON.parse(JSON.stringify(record));
    stored.quotaCallsSpent = 9999; // tampered: must be recomputed
    stored.results.push(
      { ...stored.results[0] }, // duplicate cell
      { ...stored.results[0], cellId: 'ghost__finance__r1' }, // unknown cell
      { ...stored.results[1], cellId: stored.cells[2].cellId, impressions: 'lots' }, // corrupt count
      { ...stored.results[1], cellId: stored.cells[3].cellId, postedUrl: 'http://insecure.example/x' },
    );
    const loaded = sanitizePersistedTrialRecord(stored);
    assert.ok(loaded);
    assert.equal(loaded.results.length, 3, 'only the https-invalid-url result joins the originals, url stripped');
    assert.equal(loaded.results[2].postedUrl, undefined);
    assert.equal(loaded.quotaCallsSpent, 5 + 3);
    assert.equal(loaded.results[0].impressions, 1000);
    assert.equal(loaded.results[1].stayedPast3s, 700);
  });

  it('unverifiable records drop whole; list sanitiser dedupes ids and caps', () => {
    const { record } = buildRecord();
    assert.equal(sanitizePersistedTrialRecord(null), null);
    assert.equal(sanitizePersistedTrialRecord({ ...record, version: 'other' }), null);
    assert.equal(sanitizePersistedTrialRecord({ ...record, results: [] }), null);
    assert.equal(sanitizePersistedTrialRecord({ ...record, anchorVariantId: 'ghost' }), null);
    assert.deepEqual(sanitizePersistedTrialRecords('nope'), []);
    assert.deepEqual(sanitizePersistedTrialRecords(undefined), []);
    const list = sanitizePersistedTrialRecords([record, record, { junk: true }]);
    assert.equal(list.length, 1);
  });

  it('append dedupes by id (first snapshot stands) and drops oldest over cap', () => {
    const { record } = buildRecord();
    const first = appendPersistedTrialRecord([], record);
    assert.equal(first.deduped, false);
    const again = appendPersistedTrialRecord(first.records, { ...record, quotaCallsSpent: 1 });
    assert.equal(again.deduped, true);
    assert.equal(again.records.length, 1);
    assert.equal(again.records[0].quotaCallsSpent, 5);
    let records = first.records;
    for (let i = 0; i < 25; i++) {
      records = appendPersistedTrialRecord(records, { ...record, id: `trial-extra-${i}` }).records;
    }
    assert.equal(records.length, 20);
    assert.ok(!records.some((r) => r.id === 'trial-test-1'), 'oldest dropped at cap');
  });

  it('summary recomputes comparison + stop from persisted cells/results', () => {
    const { plan, record } = buildRecord();
    const summary = summarizePersistedTrialRecord(record);
    const live = compareTrialToAnchor(plan, record.results);
    assert.deepEqual(
      summary.comparison.variants.map((v) => [v.hookVariantId, v.verdict, v.impressions]),
      live.variants.map((v) => [v.hookVariantId, v.verdict, v.impressions]),
    );
    assert.equal(summary.stop.cellsRecorded, 2);
    assert.equal(summary.stop.quotaCallsSpent, 5);
  });
});
