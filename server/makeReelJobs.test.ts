import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getMakeReelJob, startMakeReelJob } from './makeReelJobs';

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

describe('makeReelJobs stage reporting', () => {
  it('executor stage labels land on the job for progress polling', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const job = startMakeReelJob('creator-a', async (reportStage) => {
      reportStage('2. Orchestrator, Council & Script');
      await gate;
      reportStage('4. Independent Stranger Critique');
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
