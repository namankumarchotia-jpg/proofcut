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

describe('batch42 makeReelJobs owner fixes', () => {
  it('cap/watchdog/kind/creator exact-validated', () => {
    const exec = async () => ({ statusCode: 201, body: {} });
    assert.throws(() => new MakeReelJobStore({ maxConcurrentPerCreator: Number.NaN }));
    assert.throws(() => new MakeReelJobStore({ maxConcurrentPerCreator: Infinity }));
    assert.throws(() => new MakeReelJobStore({ maxJobMs: 0 }));
    const store = new MakeReelJobStore();
    assert.throws(() => store.start('c', exec, { maxConcurrentPerCreator: 1.5 }));
    assert.throws(() => store.start('c', exec, { maxJobMs: Number.NaN }));
    assert.throws(() => store.start('c', exec, { kind: 'publish' as never }));
    assert.throws(() => store.start('', exec));
  });

  it('idempotency: long keys hash (no truncation collision), kind binds', async () => {
    const store = new MakeReelJobStore();
    const exec = async () => ({ statusCode: 201, body: {} });
    const key = 'k'.repeat(200);
    const a = store.start('c', exec, { idempotencyKey: `${key}-A` });
    await tick();
    assert.notEqual(
      store.start('c', exec, { idempotencyKey: `${key}-B` }).id, a.id);
    await tick();
    assert.equal(
      store.start('c', exec, { idempotencyKey: `${key}-A` }).id, a.id);
    assert.notEqual(store.start('c', exec,
      { idempotencyKey: `${key}-A`, kind: 'rework' }).id, a.id);
  });

  it('null result body never finishes done; corrupt costs never within_cap', async () => {
    const store = new MakeReelJobStore();
    const job = store.start('c', async (report) => {
      report({ stage: 'Script', progress: Number.NaN, costUsd: -5, costCapUsd: Infinity });
      return { statusCode: 200, body: null } as never;
    });
    await tick();
    assert.equal(store.get('c', job.id)?.status, 'error');
    assert.equal(store.get('c', job.id)?.result?.body.code, 'JOB_RESULT_INVALID');
    const out = serializeMakeReelJob({
      ...job,
      progress: { stage: 'X', progress: 999, costUsd: -5, costCapUsd: Infinity, updatedAt: 1 },
    } as never);
    assert.equal(out.costGuardrail, 'unmeasured');
    assert.equal(out.progress, 100); // clamped, never 999
    assert.doesNotThrow(() => serializeMakeReelJob(null as never));
  });

  it('persisted records validate on load: forged skipped, valid loads', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-jobs42-'));
    const store1 = new MakeReelJobStore({ dir });
    const good = store1.start('creator-a',
      async () => ({ statusCode: 201, body: { run: { id: 'r1' } } }));
    await tick();
    const now = Date.now();
    fs.writeFileSync(path.join(dir, 'job-forged.json'), JSON.stringify({
      id: 'job-forged', creatorId: 'creator-a', status: 'approved_published',
      kind: 'generation', createdAt: now, finishedAt: now,
      progress: { stage: 'Done', progress: 100, updatedAt: now },
      providerAttempts: [], events: [],
      result: { statusCode: 200, body: {} }, persistedVersion: 1,
    }));
    fs.writeFileSync(path.join(dir, 'job-nullbody.json'), JSON.stringify({
      id: 'job-nullbody', creatorId: 'creator-a', status: 'done',
      kind: 'generation', createdAt: now, finishedAt: now,
      progress: { stage: 'Done', progress: 100, updatedAt: now },
      providerAttempts: [], events: [],
      result: { statusCode: 200, body: null }, persistedVersion: 1,
    }));
    const store2 = new MakeReelJobStore({ dir });
    assert.equal(store2.get('creator-a', good.id)?.status, 'done');
    assert.equal(store2.get('creator-a', 'job-forged'), null);
    assert.equal(store2.get('creator-a', 'job-nullbody'), null);
  });
});

describe('batch80 makeReelJobs owner fixes (batch79 hunt #3)', () => {
  const PHONE = '9876543210';
  const BEN = '৯৮৭৬৫৪৩২১০১';
  const noEcho = (v: unknown) => {
    const text = typeof v === 'string' ? v : JSON.stringify(v);
    assert.ok(!text.includes(PHONE), text.slice(0, 300));
    assert.ok(!text.includes(BEN), text.slice(0, 300));
    assert.ok(!/guaranteed/i.test(text), text.slice(0, 300));
  };
  const getter = (key: string, base: Record<string, unknown> = {}) => {
    Object.defineProperty(base, key, {
      get() { throw new Error(`boom guaranteed ${BEN}`); },
    });
    return base;
  };

  it('creatorId/idempotencyKey slug-id validated: guarantee/phone rejected, no echo, not stored', async () => {
    const store = new MakeReelJobStore();
    let runs = 0;
    const exec = async () => { runs += 1; return { statusCode: 201, body: {} }; };
    for (const badCreator of [
      `guaranteed-${BEN}`, 'guaranteed', PHONE, `call-${PHONE}`,
      'nine-eight-seven-six-five-four', 'creator a', 'creator/a',
      'a@b.example', 'rights-cleared-creator', '',
    ]) {
      assert.throws(() => store.start(badCreator, exec),
        (e: Error) => { noEcho(e.message); return e instanceof TypeError; });
    }
    for (const badKey of [
      `guaranteed ${BEN}`, PHONE, `key-${PHONE}`, 'guaranteed',
      'nine eight seven six five', 'key with spaces', 'key/with/slash',
      `${'k'.repeat(200)}-guaranteed-${BEN}`,
    ]) {
      assert.throws(
        () => store.start('creator-a', exec, { idempotencyKey: badKey }),
        (e: Error) => { noEcho(e.message); return e instanceof TypeError; });
    }
    assert.equal(runs, 0);
    // Legit slug/UUID ids still work; long valid keys hash, not echo.
    const uuidKey = '123e4567-e89b-12d3-a456-426614174000';
    const a = store.start('dead_deeds', exec, { idempotencyKey: uuidKey });
    assert.equal(a.idempotencyKey, uuidKey);
    await tick();
    const longKey = 'k'.repeat(200);
    const b = store.start('creator-1', exec, { idempotencyKey: longKey });
    assert.match(b.idempotencyKey ?? '', /^sha256:[0-9a-f]{64}$/);
    await tick();
    assert.equal(runs, 2);
    // Invalid creator lookups fail closed.
    assert.equal(store.get(`guaranteed-${BEN}`, a.id), null);
    assert.equal(store.cancel(PHONE, a.id), null);
  });

  it('2999/future store clock clamps to server time, disclosed; past clock honoured', async () => {
    const forged = new MakeReelJobStore(
      { now: () => Date.parse('2999-01-01') });
    const job = forged.start('creator-a',
      async () => ({ statusCode: 201, body: {} }));
    assert.ok(job.createdAt <= Date.now() + 5 * 60_000);
    assert.equal(job.clockClamped, true);
    await tick();
    const payload = serializeMakeReelJob(job);
    assert.equal(payload.clockClamped, true);
    assert.match(String(payload.clockNote), /clamped to server time/);
    assert.ok((payload.elapsedMs as number) < 60_000);
    const past = Date.parse('2026-12-14T12:00:00Z');
    const pastStore = new MakeReelJobStore({ now: () => past });
    const pastJob = pastStore.start('creator-a',
      async () => ({ statusCode: 201, body: {} }));
    assert.equal(pastJob.createdAt, past);
    assert.equal(pastJob.clockClamped, undefined);
    await tick();
    // Forged serialize clocks/timestamps clamp + disclose too.
    const ser = serializeMakeReelJob({
      id: 'job-1', creatorId: 'c', status: 'done',
      createdAt: Date.parse('2999-01-01'),
      finishedAt: Date.parse('2999-01-02'),
      progress: { stage: 'Done', progress: 100, updatedAt: past },
      providerAttempts: [], events: [], kind: 'generation',
      result: { statusCode: 200, body: {} },
    } as never, Date.parse('2999-01-03'));
    assert.equal(ser.clockClamped, true);
    assert.equal(ser.elapsedMs, 0);
  });

  it('serialize bounded + screened echo; legit run body and media path pass', () => {
    const ser = serializeMakeReelJob({
      id: `job-guaranteed-${BEN}`, creatorId: 'c', status: 'done',
      createdAt: Date.now() - 1000, finishedAt: Date.now(),
      progress: {
        stage: `guaranteed ${BEN}`, progress: 100,
        message: `call ${PHONE}`, updatedAt: Date.now(),
      },
      providerAttempts: [
        ...Array.from({ length: 2000 }, () => ({
          stage: 's', provider: `guaranteed${BEN}`, model: 'm',
          status: 'ok', ms: 1, detail: `call ${BEN}`,
        })),
        { stage: 'Script', provider: 'groq', model: 'openai/gpt-oss-120b',
          status: 'ok', ms: 12, detail: `call ${BEN}` },
      ],
      events: Array.from({ length: 2000 }, () => ({
        kind: 'stage', stageId: 'script', stageLabel: `guaranteed ${BEN}`,
        narration: `call ${BEN}`, seq: 1, at: Date.now(), elapsedMs: 1,
      })),
      kind: 'generation',
      result: {
        statusCode: 200,
        body: {
          note: `guaranteed ${BEN}`,
          run: { id: 'r1', mediaUrl: '/api/creators/dead_deeds/videos/1734000000000.mp4' },
          apiKey: 'SECRET123',
          nested: { [`guaranteed-${BEN}`]: 'x', ok: 'draft ready' },
          clockClamped: false,
        },
      },
    } as never);
    noEcho(ser);
    assert.ok(!JSON.stringify(ser).includes('SECRET123'));
    assert.equal(ser.jobId, 'unknown');
    assert.equal(ser.stage, 'Unknown');
    assert.equal(ser.progressMessage, undefined);
    assert.ok((ser.providerAttempts as unknown[]).length <= 50);
    assert.ok((ser.processEvents as unknown[]).length <= 200);
    assert.equal(ser.lastProvider, 'groq');
    const run = ser.run as { id: string; mediaUrl: string };
    assert.equal(run.id, 'r1');
    assert.ok(run.mediaUrl.endsWith('.mp4'));
    assert.equal((ser.nested as Record<string, unknown>).ok, 'draft ready');
  });

  it('getter params fail closed without throwing foreign text', async () => {
    for (const key of ['result', 'progress', 'providerAttempts',
      'events', 'provenance', 'status', 'id', 'createdAt']) {
      let payload: Record<string, unknown> | undefined;
      assert.doesNotThrow(() => {
        payload = serializeMakeReelJob(getter(key, {
          id: 'job-1', status: 'error', createdAt: Date.now(),
          progress: { stage: 'Script', progress: 10, updatedAt: Date.now() },
          providerAttempts: [], events: [], kind: 'generation',
        }) as never);
      });
      noEcho(payload);
    }
    const store = new MakeReelJobStore();
    let runs = 0;
    const exec = async () => { runs += 1; return { statusCode: 201, body: {} }; };
    assert.throws(
      () => store.start('creator-a', exec, getter('idempotencyKey') as never),
      (e: Error) => { noEcho(e.message); return e instanceof TypeError; });
    assert.throws(
      () => new MakeReelJobStore(getter('dir') as never),
      (e: Error) => { noEcho(e.message); return e instanceof TypeError; });
    assert.equal(runs, 0);
    // Getter progress updates are ignored; the job still finishes.
    const job = store.start('creator-a', async (report) => {
      report(getter('stage', { progress: 40 }) as never);
      report({ stage: `guaranteed ${BEN}`, message: `call ${BEN}` });
      return { statusCode: 201, body: { note: `guaranteed ${BEN}` } };
    });
    await tick();
    assert.equal(store.get('creator-a', job.id)?.status, 'done');
    noEcho(serializeMakeReelJob(job));
    noEcho(job.result);
    // Sensitive executor throws become a generic stored error.
    const failed = store.start('creator-b', async () => {
      throw new Error(`guaranteed call ${BEN}`);
    });
    await tick();
    assert.equal(store.get('creator-b', failed.id)?.status, 'error');
    noEcho(serializeMakeReelJob(failed));
    noEcho(failed.result);
  });

  it('persisted guarantee/phone records never load or echo; bad key dropped', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-jobs80-'));
    try {
      const now = Date.now();
      const base = {
        status: 'done', kind: 'generation', createdAt: now,
        finishedAt: now,
        progress: { stage: 'Done', progress: 100, updatedAt: now },
        providerAttempts: [], events: [],
        result: { statusCode: 200, body: {} }, persistedVersion: 1,
      };
      fs.writeFileSync(path.join(dir, 'job-badcreator.json'), JSON.stringify({
        ...base, id: 'job-badcreator', creatorId: `guaranteed-${BEN}`,
      }));
      fs.writeFileSync(path.join(dir, 'job-future.json'), JSON.stringify({
        ...base, id: 'job-future', creatorId: 'creator-a',
        createdAt: Date.parse('2999-01-01'),
        finishedAt: Date.parse('2999-01-01'),
      }));
      fs.writeFileSync(path.join(dir, 'job-screened.json'), JSON.stringify({
        ...base, id: 'job-screened', creatorId: 'creator-a',
        idempotencyKey: `guaranteed ${BEN}`,
        progress: {
          stage: `guaranteed ${BEN}`, progress: 100,
          message: `call ${BEN}`, updatedAt: now,
        },
        providerAttempts: [{
          stage: 's', provider: `guaranteed${BEN}`, model: 'm',
          status: 'ok', ms: 1,
        }],
        result: { statusCode: 200, body: { note: `guaranteed ${BEN}` } },
      }));
      const store = new MakeReelJobStore({ dir });
      assert.equal(store.get('creator-a', 'job-badcreator'), null);
      assert.equal(store.get('creator-a', 'job-future'), null);
      const screened = store.get('creator-a', 'job-screened');
      assert.equal(screened?.status, 'done');
      assert.equal(screened?.idempotencyKey, undefined);
      noEcho(screened);
      noEcho(serializeMakeReelJob(screened!));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
