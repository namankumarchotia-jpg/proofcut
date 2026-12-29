import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emptyCostLedger, ledgerSpend, recordCost, seedCostLedgerFromAudit } from './costLedger';
import { appendAuditEvent, computeWorkspaceDaySpendUsd, computeWorkspaceSpendSummary, getCostLedger } from './store';
import type { CreatorWorkspace } from '../src/types/studio';

describe('cost ledger (separate from 250-event audit truncation)', () => {
  it('day/month/total buckets accumulate and survive audit rollover', () => {
    const ws = { auditLog: [] } as unknown as CreatorWorkspace;
    // 300 events: audit view keeps 250, ledger must keep all spend.
    for (let i = 0; i < 300; i++) {
      appendAuditEvent(ws, { stage: 'Gen', action: 'a', why: 'w', evidence: 'e', costUsd: 0.01, costInr: 0.85 });
    }
    assert.equal(ws.auditLog.length, 250);
    const summary = computeWorkspaceSpendSummary(ws);
    assert.equal(summary.totalUsd, 3);
    assert.equal(summary.todayUsd, 3);
    assert.equal(summary.monthUsd, 3);
    assert.equal(computeWorkspaceDaySpendUsd(ws), 3);
  });

  it('unknown cost adds $0 but is counted, never hidden', () => {
    const ledger = emptyCostLedger();
    const now = Date.now();
    recordCost(ledger, { stage: 'Critique', costUsd: 0, costUnknown: true, at: new Date(now - 2 * 3600_000).toISOString() });
    recordCost(ledger, { stage: 'Script', costUsd: 0.02, at: new Date(now - 3600_000).toISOString() });
    const spend = ledgerSpend(ledger, new Date(now).toISOString());
    assert.equal(spend.todayUsd, 0.02);
    assert.equal(spend.unknownCostEvents, 1);
  });

  it('seeding from audit counts only retained events and says so', () => {
    const ledger = seedCostLedgerFromAudit([
      { timestamp: '2026-12-09T09:00:00.000Z', stage: 'Gen', costUsd: 0.05 },
      { timestamp: '2026-11-30T09:00:00.000Z', stage: 'Gen', costUsd: 0.07 },
    ], '2026-12-09T10:00:00.000Z');
    assert.equal(ledger.seededFromAuditEvents, 2);
    assert.equal(ledger.totalUsd, 0.12);
    assert.equal(ledgerSpend(ledger, '2026-12-09T10:00:00.000Z').monthUsd, 0.05);
  });

  it('entries carry edit-plan/recipe/technique provenance, sanitised', () => {
    const ws = { auditLog: [] } as unknown as CreatorWorkspace;
    appendAuditEvent(
      ws,
      { stage: 'Gen', action: 'a', why: 'w', evidence: 'e', costUsd: 0, costInr: 0 },
      { jobId: 'job-1', editPlanVersion: 'dsl-v1', recipeId: 'fast-cut', techniqueIds: ['beat-cut', 'beat-cut', ''] }
    );
    const entry = getCostLedger(ws).recentEntries[0];
    assert.equal(entry.jobId, 'job-1');
    assert.equal(entry.editPlanVersion, 'dsl-v1');
    assert.deepEqual(entry.techniqueIds, ['beat-cut']);
  });
});

describe('batch27 corrupt ledger fails closed', () => {
  it('corrupt bucket/total/clock read NaN, corrupt record counts unknown', () => {
    const l = emptyCostLedger(); l.byDayUsd['2026-12-14'] = NaN; l.totalUsd = -5;
    const sp = ledgerSpend(l, '2026-12-14T10:00:00.000Z');
    assert.ok(Number.isNaN(sp.todayUsd) && Number.isNaN(sp.totalUsd));
    assert.ok(Number.isNaN(ledgerSpend(emptyCostLedger(), 'not-a-date').todayUsd));
    const l2 = emptyCostLedger(); recordCost(l2, { stage: 'x', costUsd: NaN });
    assert.equal(l2.unknownCostEvents, 1); assert.equal(l2.totalUsd, 0);
  });
});
