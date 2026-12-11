import { test } from 'node:test';
import assert from 'node:assert/strict';
import { licenceLabel, licenceStateFrom, evidenceChip, preRunCost, watchedGate, quickRepairPlan, receiptRows } from './v13Review';

test('V13 licence wording is one label everywhere', () => {
  assert.equal(licenceLabel('check'), 'Licence: CHECK');
  assert.equal(licenceStateFrom('licence unknown'), 'unknown');
  assert.equal(licenceStateFrom('CC BY 4.0'), 'recorded');
  assert.equal(licenceStateFrom(''), 'unknown');
});

test('V13 measured XOR hypothesis, never both', () => {
  assert.equal(evidenceChip({ sampleSize: 3 }).kind, 'measured');
  assert.equal(evidenceChip({ sampleSize: 3, hypothesis: true }).kind, 'hypothesis');
  assert.equal(evidenceChip({}).label, 'HYPOTHESIS — NOT MEASURED');
});

test('V13 provider and cost shown before run, nothing invented', () => {
  const c = preRunCost({ provider: 'Groq', estimatedUsd: 0, capUsd: 1 });
  assert.match(c.providerLabel, /Groq/);
  assert.match(c.estimateLabel, /₹0\.00/);
  assert.match(preRunCost({}).providerLabel, /free seat first/);
});

test('V13 watched-90 gate agency only', () => {
  assert.equal(watchedGate({ mode: 'agency', watchedSec: 9, durationSec: 10 }).ok, true);
  assert.equal(watchedGate({ mode: 'agency', watchedSec: 5, durationSec: 10 }).ok, false);
  assert.equal(watchedGate({ mode: 'personal', watchedSec: 0, durationSec: 10 }).ok, true);
});

test('V13 quick repair from real signals only', () => {
  assert.deepEqual(quickRepairPlan({}), []);
  const plan = quickRepairPlan({ silenceSec: 2, loudnessLufs: -27, licence: 'unknown' });
  assert.deepEqual(plan.map((p) => p.id), ['silence', 'loudness', 'licence']);
});

test('V13 receipt never invents missing values', () => {
  const rows = receiptRows({});
  assert.ok(rows.every((r) => r.value !== ''));
  assert.match(rows.find((r) => r.label === 'Provider')!.value, /not recorded/);
});
