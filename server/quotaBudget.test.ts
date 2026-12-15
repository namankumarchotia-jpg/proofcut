import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  createQuotaBudget,
  DEFAULT_LANE_CAPS,
  DEFAULT_QUOTA_CONFIG,
  isProtectedLane,
  QUOTA_LANES,
  quotaConfigFromEnv,
  validateQuotaConfig,
} from './quotaBudget';

const DAY1 = Date.UTC(2026, 11, 12, 10, 0, 0);
const DAY2 = Date.UTC(2026, 11, 13, 10, 0, 0);

function inMemory() {
  return createQuotaBudget({ stateFile: null, now: () => DAY1 });
}

describe('quotaBudget config (caps sum + reserve <= shared total)', () => {
  it('defaults: caps 6/3/2/2/2/1/1/1 sum to 18, reserve 2, total 20 (batch 19 lanes funded by reallocation)', () => {
    assert.deepEqual(DEFAULT_LANE_CAPS, {
      generation: 6,
      critique: 3,
      vision: 2,
      stt: 2,
      tts: 2,
      setup: 1,
      video_learning: 1,
      sweep_ml: 1,
    });
    const sum = QUOTA_LANES.reduce((s, lane) => s + DEFAULT_LANE_CAPS[lane], 0);
    assert.equal(sum, 18);
    assert.equal(DEFAULT_QUOTA_CONFIG.totalDaily, 20);
    assert.equal(DEFAULT_QUOTA_CONFIG.reserve, 2);
    assert.deepEqual(validateQuotaConfig(DEFAULT_QUOTA_CONFIG), []);
  });

  it('generation+critique protected; vision/STT/TTS/setup/video-learning/sweep-ML capped', () => {
    assert.equal(isProtectedLane('generation'), true);
    assert.equal(isProtectedLane('critique'), true);
    assert.equal(isProtectedLane('vision'), false);
    assert.equal(isProtectedLane('stt'), false);
    assert.equal(isProtectedLane('tts'), false);
    assert.equal(isProtectedLane('setup'), false);
    assert.equal(isProtectedLane('video_learning'), false);
    assert.equal(isProtectedLane('sweep_ml'), false);
  });

  it('rejects caps that over-subscribe the pool; factory throws', () => {
    const bad = {
      totalDaily: 20,
      reserve: 2,
      caps: { generation: 10, critique: 4, vision: 10, stt: 2, tts: 2, setup: 1, video_learning: 1, sweep_ml: 2 },
    };
    assert.match(validateQuotaConfig(bad).join(' '), /over the 20\/day shared total/);
    assert.throws(() => createQuotaBudget({ config: bad, stateFile: null }), /Invalid quota budget/);
    assert.ok(validateQuotaConfig({ totalDaily: 0, reserve: -1, caps: { ...DEFAULT_LANE_CAPS, vision: 1.5 } }).length >= 3);
  });

  it('env overrides apply when valid, fall back whole when invalid', () => {
    const ok = quotaConfigFromEnv({ PROOFCUT_QUOTA_VISION_CAP: '0', PROOFCUT_QUOTA_GENERATION_CAP: '8' } as NodeJS.ProcessEnv);
    assert.equal(ok.caps.vision, 0);
    assert.equal(ok.caps.generation, 8);
    const bad = quotaConfigFromEnv({ PROOFCUT_QUOTA_VISION_CAP: '10' } as NodeJS.ProcessEnv);
    assert.deepEqual(bad.caps, DEFAULT_LANE_CAPS); // 10 was the old isolated vision cap; it no longer fits
  });
});

describe('quotaBudget spend/remaining', () => {
  it('vision stops at its cap and cannot touch the reserve', () => {
    const budget = inMemory();
    for (let i = 0; i < 2; i++) assert.equal(budget.trySpend('vision').allowed, true);
    const denied = budget.trySpend('vision');
    assert.equal(denied.allowed, false);
    assert.equal(denied.fromReserve, 0);
    assert.match(denied.disclosure, /stock vision skipped for quota budget/);
    assert.match(denied.disclosure, /2\/2 used today/);
    assert.match(denied.disclosure, /capped lanes cannot draw the reserve/);
    // The reserve and protected lanes are untouched by the capped lane.
    assert.equal(budget.snapshot().reserveRemaining, 2);
    assert.equal(budget.remaining('generation'), 8); // 6 cap + 2 reserve
    assert.equal(budget.trySpend('generation').allowed, true);
  });

  it('protected lanes draw the reserve only after their own cap', () => {
    const budget = inMemory();
    for (let i = 0; i < 6; i++) {
      const r = budget.trySpend('generation');
      assert.equal(r.allowed, true);
      assert.equal(r.fromReserve, 0);
    }
    const fromReserve = budget.trySpend('generation');
    assert.equal(fromReserve.allowed, true);
    assert.equal(fromReserve.fromReserve, 1);
    assert.match(fromReserve.disclosure, /1 from reserve/);
    assert.equal(budget.trySpend('critique', 3).allowed, true);
    assert.equal(budget.trySpend('critique').allowed, true); // last reserve call
    const exhausted = budget.trySpend('generation');
    assert.equal(exhausted.allowed, false);
    assert.match(exhausted.disclosure, /reserve 2\/2 drawn/);
  });

  it('whole pool can never exceed 20 counted calls', () => {
    const budget = inMemory();
    let allowed = 0;
    for (const lane of QUOTA_LANES) {
      for (let i = 0; i < 15; i++) if (budget.trySpend(lane).allowed) allowed += 1;
    }
    assert.equal(allowed, 20);
    const snap = budget.snapshot();
    assert.equal(snap.totalSpentToday, 20);
    assert.equal(snap.totalRemaining, 0);
    assert.match(snap.disclosure, /20\/20 shared calls counted/);
  });

  it('multi-call spend is all-or-nothing', () => {
    const budget = inMemory();
    assert.equal(budget.trySpend('stt', 2).allowed, true);
    assert.equal(budget.trySpend('vision', 4).allowed, false); // cap is 2
    assert.equal(budget.snapshot().lanes.vision.spentToday, 0); // nothing half-counted
  });

  it('cap 0 disables a capped lane with an honest disclosure', () => {
    const budget = createQuotaBudget({
      config: { totalDaily: 20, reserve: 2, caps: { ...DEFAULT_LANE_CAPS, vision: 0, generation: 8 } },
      stateFile: null,
      now: () => DAY1,
    });
    const denied = budget.trySpend('vision');
    assert.equal(denied.allowed, false);
    assert.match(denied.disclosure, /lane disabled \(daily cap 0\)/);
    assert.match(
      budget.skipDisclosure('vision', 'tag ranking used instead'),
      /stock vision skipped for quota budget.*tag ranking used instead/
    );
  });

  it('a new UTC day resets lane and reserve counts', () => {
    // Batch 76 flip: an explicit tomorrow clock no longer mints a
    // fresh allowance (far-from-real-time clocks deny), so the day
    // rolls by advancing the injected reference clock — the
    // trusted seam — instead of passing DAY2 per call.
    let now = DAY1;
    const budget = createQuotaBudget({ stateFile: null, now: () => now });
    budget.trySpend('vision', 2);
    budget.trySpend('generation', 8);
    assert.equal(budget.remaining('vision', DAY1), 0);
    assert.equal(budget.remaining('vision', DAY2), 0); // forged future clock: unmeasured
    now = DAY2;
    assert.equal(budget.remaining('vision'), 2);
    assert.equal(budget.snapshot().reserveRemaining, 2);
    assert.equal(budget.snapshot().totalSpentToday, 0);
  });

  it('snapshot discloses in-memory-only operation', () => {
    const snap = inMemory().snapshot();
    assert.equal(snap.persisted, false);
    assert.match(snap.disclosure, /in-memory only/);
    assert.equal(snap.day, '2026-12-12');
  });
});

describe('quotaBudget persistence (stockVision-style JSON ledger)', () => {
  it('spend survives a new instance on the same file; corrupt file recreates', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quota-test-'));
    const file = path.join(dir, 'quota_budget.json');
    const first = createQuotaBudget({ stateFile: file, now: () => DAY1 });
    first.trySpend('vision', 2);
    first.trySpend('generation', 7); // 6 cap + 1 reserve
    const second = createQuotaBudget({ stateFile: file, now: () => DAY1 });
    assert.equal(second.snapshot().lanes.vision.spentToday, 2);
    assert.equal(second.snapshot().reserveSpentToday, 1);
    assert.equal(second.snapshot().persisted, true);

    fs.writeFileSync(file, 'not json{');
    const recovered = createQuotaBudget({ stateFile: file, now: () => DAY1 });
    assert.equal(recovered.snapshot().totalSpentToday, 0);
    assert.equal(recovered.trySpend('critique').allowed, true);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
