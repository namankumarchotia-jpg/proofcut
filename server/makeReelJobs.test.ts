import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  MakeReelJobBusyError,
  MakeReelJobStore,
  getMakeReelJob,
  serializeMakeReelJob,
  startMakeReelJob,
} from './makeReelJobs';

const tick = () => new Promise((r) => setTimeout(r, 10));

describe('makeReelJobs', () => {
  it('running -> done with result body', async () => {
    const job = startMakeReelJob('creator-a', async () => ({ statusCode: 201, body: { run: { id: 'r1' } } }));
    assert.equal(job.status, 'running');
    await tick();
    const got = getMakeReelJob('creator-a', job.id);
    assert.equal(got?.status, 'done');
    assert.deepEqual(got?.result?.body, { run: { id: 'r1' } });
  });

  it('error result and thrown error both become JSON error jobs, never crash', async () => {
    const a = startMakeReelJob('creator-a', async () => ({
      statusCode: 429,
      body: { error: 'quota', stage: 'Script', statusCode: 429 },
    }));
    const b = startMakeReelJob('creator-b', async () => {
      throw new Error('boom');
    });
    await tick();
    assert.equal(getMakeReelJob('creator-a', a.id)?.status, 'error');
    assert.equal(getMakeReelJob('creator-b', b.id)?.status, 'error');
    assert.equal(getMakeReelJob('creator-b', b.id)?.result?.body.error, 'boom');
  });

  it('unknown or other-creator job is null (poll returns JSON 404)', () => {
    assert.equal(getMakeReelJob('creator-a', 'job-nope'), null);
    const job = startMakeReelJob('creator-a', async () => ({ statusCode: 201, body: {} }));
    assert.equal(getMakeReelJob('creator-b', job.id), null);
  });
});

describe('makeReelJobs structured progress (PR-B)', () => {
  it('poll payload carries stage/progress/elapsed/provider attempts while running', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const job = startMakeReelJob('creator-a', async (report) => {
      report({ stage: '2. Orchestrator, Council & Script', progress: 25 });
      report({ providerAttempt: { stage: 'Script', provider: 'meta', model: 'muse-spark-1.3', status: 402, ms: 120 } });
      report({ stage: '2. Orchestrator, Council & Script', progress: 10 }); // must not rewind
      await gate;
      return { statusCode: 201, body: { run: { id: 'r2' } } };
    });
    await tick();
    const running = serializeMakeReelJob(job, job.createdAt + 5_000);
    assert.equal(running.status, 'running');
    assert.equal(running.stage, '2. Orchestrator, Council & Script');
    assert.equal(running.progress, 25);
    assert.equal(running.elapsedMs, 5_000);
    assert.deepEqual(running.providerAttempts, [
      { stage: 'Script', provider: 'meta', model: 'muse-spark-1.3', status: 402, ms: 120 },
    ]);
    release();
    await tick();
    const done = serializeMakeReelJob(job);
    assert.equal(done.status, 'done');
    assert.equal(done.progress, 100);
    assert.deepEqual(done.run, { id: 'r2' });
  });

  it('error job keeps stage/code/provider in the poll payload', async () => {
    const job = startMakeReelJob('creator-a', async (report) => {
      report({ stage: '4. Independent Stranger Critique', progress: 82 });
      return {
        statusCode: 402,
        body: { error: 'no balance', stage: '4. Independent Stranger Critique', code: 'PROVIDER_CHAIN_FAILED_402', provider: 'meta', statusCode: 402 },
      };
    });
    await tick();
    const out = serializeMakeReelJob(job);
    assert.equal(out.status, 'error');
    assert.equal(out.stage, '4. Independent Stranger Critique');
    assert.equal(out.code, 'PROVIDER_CHAIN_FAILED_402');
    assert.equal(out.provider, 'meta');
    assert.equal(out.progress, 82);
  });
});

describe('job cost guardrail fields (ideas #5/#23)', () => {
  it('serialize carries running cost, cap, guardrail state and last provider', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const job = startMakeReelJob('creator-a', async (report) => {
      report({ stage: 'Script', progress: 25, costUsd: 0.0012, costCapUsd: 0.05 });
      report({ providerAttempt: { stage: 'Script', provider: 'groq', model: 'openai/gpt-oss-120b', status: 'ok', ms: 163 } });
      await gate;
      return { statusCode: 201, body: {} };
    });
    await tick();
    const out = serializeMakeReelJob(job);
    assert.equal(out.costUsd, 0.0012);
    assert.equal(out.costCapUsd, 0.05);
    assert.equal(out.costGuardrail, 'within_cap');
    assert.equal(out.lastProvider, 'groq');
    release();
    await tick();
  });
});
describe('makeReelJobs stage reporting', () => {
  it('executor stage labels land on the job for progress polling', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const job = startMakeReelJob('creator-a', async (report) => {
      report({ stage: '2. Orchestrator, Council & Script' });
      await gate;
      report({ stage: '4. Independent Stranger Critique' });
      return { statusCode: 201, body: {} };
    });
    await tick();
    assert.equal(getMakeReelJob('creator-a', job.id)?.stage, '2. Orchestrator, Council & Script');
    release();
    await tick();
    assert.equal(getMakeReelJob('creator-a', job.id)?.status, 'done');
    assert.equal(getMakeReelJob('creator-a', job.id)?.stage, '4. Independent Stranger Critique');
  });
});

describe('persistent jobs: restart, cap, cancel, idempotency (Round 2)', () => {
  const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-jobs-'));
  const gated = () => {
    let release!: (v: { statusCode: number; body: Record<string, unknown> }) => void;
    const gate = new Promise<{ statusCode: number; body: Record<string, unknown> }>((r) => { release = r; });
    return { gate, release };
  };

  it('finished job survives restart; running job is honestly interrupted', async () => {
    const dir = tmpDir();
    const store1 = new MakeReelJobStore({ dir });
    const done = store1.start('creator-a', async () => ({ statusCode: 201, body: { run: { id: 'r9' } } }));
    await tick();
    const { gate } = gated();
    const running = store1.start('creator-b', async (report) => {
      report({ stage: '2. Script', progress: 25 });
      return gate;
    });
    await tick();
    // Simulate restart: a brand-new store over the same directory.
    const store2 = new MakeReelJobStore({ dir });
    assert.equal(store2.get('creator-a', done.id)?.status, 'done');
    assert.deepEqual(store2.get('creator-a', done.id)?.result?.body, { run: { id: 'r9' } });
    const interrupted = store2.get('creator-b', running.id);
    assert.equal(interrupted?.status, 'error');
    assert.equal(interrupted?.result?.body.code, 'JOB_INTERRUPTED_RESTART');
    assert.equal(interrupted?.progress.stage, '2. Script');
  });

  it('per-creator cap: second concurrent start throws busy, other creator fine', async () => {
    const store = new MakeReelJobStore();
    const { gate, release } = gated();
    const first = store.start('creator-a', async () => gate);
    assert.throws(
      () => store.start('creator-a', async () => ({ statusCode: 201, body: {} })),
      (err: unknown) => err instanceof MakeReelJobBusyError && err.existingJobId === first.id && err.statusCode === 429
    );
    const other = store.start('creator-b', async () => ({ statusCode: 201, body: {} }));
    release({ statusCode: 201, body: {} });
    await tick();
    assert.equal(store.get('creator-a', first.id)?.status, 'done');
    assert.equal(store.get('creator-b', other.id)?.status, 'done');
    // Cap frees up after finish.
    const again = store.start('creator-a', async () => ({ statusCode: 201, body: {} }));
    await tick();
    assert.equal(store.get('creator-a', again.id)?.status, 'done');
  });

  it('idempotency key dedupes: executor runs once, same job returned', async () => {
    const store = new MakeReelJobStore();
    let runs = 0;
    const exec = async () => { runs += 1; return { statusCode: 201, body: { run: { id: 'r1' } } }; };
    const a = store.start('creator-a', exec, { idempotencyKey: 'click-123' });
    const b = store.start('creator-a', exec, { idempotencyKey: 'click-123' });
    assert.equal(a.id, b.id);
    await tick();
    const c = store.start('creator-a', exec, { idempotencyKey: 'click-123' });
    assert.equal(c.id, a.id);
    assert.equal(runs, 1);
  });

  it('cancel aborts signal, stays cancelled even if executor later resolves', async () => {
    const dir = tmpDir();
    const store = new MakeReelJobStore({ dir });
    const { gate, release } = gated();
    let seenSignal: AbortSignal | undefined;
    const job = store.start('creator-a', async (_report, signal) => { seenSignal = signal; return gate; });
    await tick();
    const cancelled = store.cancel('creator-a', job.id);
    assert.equal(cancelled?.status, 'cancelled');
    assert.equal(seenSignal?.aborted, true);
    release({ statusCode: 201, body: { run: { id: 'should-be-discarded' } } });
    await tick();
    assert.equal(store.get('creator-a', job.id)?.status, 'cancelled');
    assert.equal(serializeMakeReelJob(store.get('creator-a', job.id)!).code, 'JOB_CANCELLED');
    // Cancelled state persists across restart; other creator cannot cancel.
    assert.equal(store.cancel('creator-b', job.id), null);
    assert.equal(new MakeReelJobStore({ dir }).get('creator-a', job.id)?.status, 'cancelled');
  });

  it('provenance (edit-plan/recipe/techniques) is sanitised, persisted, serialised', async () => {
    const dir = tmpDir();
    const store = new MakeReelJobStore({ dir });
    const job = store.start('creator-a', async (report) => {
      report({ provenance: { techniqueIds: ['hook-contrast', 'hook-contrast', 'beat-cut'] } });
      return { statusCode: 201, body: {} };
    }, { provenance: { editPlanVersion: 'dsl-v1', recipeId: 'fast-cut', recipeVersion: '3' } });
    await tick();
    const out = serializeMakeReelJob(job);
    assert.deepEqual(out.provenance, {
      editPlanVersion: 'dsl-v1', recipeId: 'fast-cut', recipeVersion: '3',
      techniqueIds: ['hook-contrast', 'beat-cut'],
    });
    assert.deepEqual(new MakeReelJobStore({ dir }).get('creator-a', job.id)?.provenance, out.provenance);
  });
});

describe('makeReelJobs process events (v4 behind-the-scenes)', () => {
  it('poll payload carries sanitised timeline events: queued, stage, provider fallback, repair, done', async () => {
    const job = startMakeReelJob('creator-events', async (report) => {
      report({ stage: '1. Market Radar (US Trends)', progress: 8, costUsd: 0 });
      report({ stage: '2. Orchestrator, Council & Script', progress: 25 });
      report({ providerAttempt: { stage: 'Script', provider: 'meta', model: 'm1', status: 402, ms: 100 } });
      report({ providerAttempt: { stage: 'Script', provider: 'groq', model: 'm2', status: 'ok', ms: 900 } });
      report({ repairs: ['Hook repaired: trimmed to 8 words (api_key=FAKESECRETVALUE123456)'] });
      return { statusCode: 201, body: { run: { id: 'r-ev', generationRepairs: ['Caption scene 2 repaired.'] } } };
    }, { kind: 'full-auto' });
    await tick();
    const payload = serializeMakeReelJob(job, job.createdAt + 10_000);
    assert.equal(payload.jobKind, 'full-auto');
    const events = payload.processEvents as { kind: string; stageId: string | null; narration: string; fallback?: boolean }[];
    assert.deepEqual(events.map((e) => e.kind), ['stage', 'stage', 'stage', 'provider', 'provider', 'repair', 'repair', 'done']);
    assert.equal(events[1].stageId, 'hook');
    assert.equal(events[4].fallback, true);
    assert.equal(events[7].stageId, 'draft');
    assert.ok(!JSON.stringify(payload).includes('FAKESECRET'), 'secret must not reach poll payload');
  });

  it('failed job ends with an error event naming the stage', async () => {
    const job = startMakeReelJob('creator-events-err', async (report) => {
      report({ stage: '3. Voice Chain', progress: 62 });
      return { statusCode: 502, body: { error: 'Voice provider unavailable.', stage: '3. Voice Chain' } };
    });
    await tick();
    const events = serializeMakeReelJob(job).processEvents as { kind: string; stageId: string | null; narration: string }[];
    const last = events[events.length - 1];
    assert.equal(last.kind, 'error');
    assert.equal(last.stageId, 'captions');
    assert.match(last.narration, /Voice provider unavailable/);
  });
});
