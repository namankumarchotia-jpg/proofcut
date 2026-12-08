import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getMakeReelJob, serializeMakeReelJob, startMakeReelJob } from './makeReelJobs';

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
    const b = startMakeReelJob('creator-a', async () => {
      throw new Error('boom');
    });
    await tick();
    assert.equal(getMakeReelJob('creator-a', a.id)?.status, 'error');
    assert.equal(getMakeReelJob('creator-a', b.id)?.status, 'error');
    assert.equal(getMakeReelJob('creator-a', b.id)?.result?.body.error, 'boom');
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
