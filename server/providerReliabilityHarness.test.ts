import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIMULATION_LABEL,
  formatProviderReliabilityTable,
  runProviderReliabilitySimulation,
  type SimulatedSeatProfile,
} from './providerReliabilityHarness';

test('simulated 50-job run: per-seat attempts/success/fallback/bench/latency accounted', async () => {
  const r = await runProviderReliabilitySimulation();
  assert.equal(r.simulated, true);
  assert.equal(r.label, SIMULATION_LABEL);
  assert.match(r.label, /SIMULATED/);
  assert.match(r.label, /NOT live/);
  assert.equal(r.jobs, 50);
  assert.equal(r.jobsOk + r.jobsFailed, 50);
  assert.equal(r.stagesOk + r.stagesFailed, r.jobsOk * 2 + r.stagesFailed);
  assert.equal(r.seats.length, 9);
  for (const s of r.seats) {
    assert.equal(s.attempts, s.successes + s.failures, s.seat);
    if (s.attempts > 0) assert.ok(s.avgLatencyMs !== null && s.avgLatencyMs > 0, s.seat);
    else assert.equal(s.avgLatencyMs, null, s.seat);
  }
  // Fallback wins are attributed to exactly the fallback stages.
  assert.equal(
    r.seats.reduce((n, s) => n + s.fallbackWins, 0),
    r.fallbackStages
  );
  assert.ok(r.fallbackStages > 0, 'fallback path exercised');
  // Simulated Gemini quota exhausts at exactly its 30-success assumption.
  const flashLite = r.seats.find((s) => s.model === 'gemini-3.1-flash-lite')!;
  assert.equal(flashLite.successes, 30);
  // The unfunded Meta seat (simulated 402) gets benched and skipped.
  const meta = r.seats.find((s) => s.provider === 'meta')!;
  assert.ok(meta.failures >= 1, 'meta attempted and failed 402');
  assert.ok(meta.benchSkips > 0, 'meta bench skips counted');
  assert.equal(meta.successes, 0);
});

test('simulation is deterministic for a seed and labelled in the table', async () => {
  const a = await runProviderReliabilitySimulation({ jobs: 50, seed: 42 });
  const b = await runProviderReliabilitySimulation({ jobs: 50, seed: 42 });
  assert.deepEqual(a, b);
  const table = formatProviderReliabilityTable(a);
  assert.match(table, /SIMULATED/);
  assert.match(table, /NOT live provider reliability/);
  assert.match(table, /Bench skips/);
  assert.match(table, /Fallback wins/);
  assert.match(table, /Stage errors \(simulated\)/);
  assert.match(table, /Assumptions \(all simulated\)/);
  for (const s of a.seats) assert.ok(table.includes(s.seat), s.seat);
});

test('cost-cap hits are counted through the real checkCostLimits', async () => {
  const r = await runProviderReliabilitySimulation({
    jobs: 50,
    costLimits: { maxPerReelUsd: 0.25, maxDailyUsd: 0.05, maxMonthlyUsd: 5 },
  });
  assert.ok(r.costCapHits > 0, 'tight daily cap must hit');
  assert.equal(r.stageErrors['COST_CAP_EXCEEDED'], r.costCapHits);
  assert.ok((r.costCapBlockedBy['daily'] ?? 0) > 0);
  assert.ok(r.jobsFailed > 0, 'cost-stopped jobs fail, later stages do not run');
  const table = formatProviderReliabilityTable(r);
  assert.match(table, /Cost-cap hits by cap \(simulated\): daily x\d+/);
});

test('all seats failing surfaces stage error codes and benching, never a fake success', async () => {
  const profiles: SimulatedSeatProfile[] = [
    {
      provider: 'sim-a', model: 'a-1', successProb: 0, failureStatuses: [503],
      latencyMs: [100, 200], simulatedCostUsd: 0,
    },
    {
      provider: 'sim-b', model: 'b-1', successProb: 0, failureStatuses: [400],
      latencyMs: [100, 200], simulatedCostUsd: 0,
    },
  ];
  const r = await runProviderReliabilitySimulation({ jobs: 10, profiles });
  assert.equal(r.jobsOk, 0);
  assert.equal(r.stagesOk, 0);
  assert.equal(r.stagesFailed, 10, 'first stage fails, job stops');
  // Error code = last attempted seat's status: HTTP_400 while sim-b is
  // tried, HTTP_503 while sim-b is benched and only sim-a is attempted.
  assert.deepEqual(Object.keys(r.stageErrors).sort(), ['HTTP_400', 'HTTP_503']);
  assert.equal(r.stageErrors['HTTP_400'] + r.stageErrors['HTTP_503'], 10);
  // 400 benches sim-b for 5 simulated minutes: later jobs skip it.
  const b = r.seats.find((s) => s.provider === 'sim-b')!;
  assert.ok(b.benchSkips > 0);
  assert.equal(b.successes, 0);
  assert.equal(r.simulatedSpendUsd, 0);
});
