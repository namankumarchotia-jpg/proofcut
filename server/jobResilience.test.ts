import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it } from 'node:test';
import { MakeReelJobStore, serializeMakeReelJob } from './makeReelJobs';
import { checkUploadCapacity, sweepExpiredTempEntries } from './resourceGuards';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('job resumability / watchdog (review-fix round)', () => {
  it('hung executor fails cleanly labelled JOB_TIMEOUT; late result discarded', async () => {
    const store = new MakeReelJobStore({ maxJobMs: 40 });
    let aborted = false;
    const job = store.start('creator-1', async (_report, signal) => {
      signal.addEventListener('abort', () => { aborted = true; });
      await wait(200);
      return { statusCode: 200, body: { run: { id: 'late' } } };
    });
    await wait(90);
    const polled = store.get('creator-1', job.id);
    assert.equal(polled?.status, 'error');
    assert.equal(polled?.result?.body.code, 'JOB_TIMEOUT');
    assert.match(String(polled?.result?.body.error), /stopped.*No draft was saved/i);
    assert.equal(aborted, true);
    await wait(180); // executor resolves late
    assert.equal(store.get('creator-1', job.id)?.status, 'error', 'late success never resurrects the job');
    assert.equal(serializeMakeReelJob(store.get('creator-1', job.id)!).code, 'JOB_TIMEOUT');
  });

  it('interrupted (restart) job is labelled, finished job resumes polling with result', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-jobs-'));
    try {
      const first = new MakeReelJobStore({ dir });
      const done = first.start('c1', async () => ({ statusCode: 200, body: { run: { id: 'r1' } } }));
      const stuck = first.start('c2', () => new Promise(() => {})); // never settles
      await wait(30);
      assert.equal(first.get('c1', done.id)?.status, 'done');
      // Simulate restart: a fresh store over the same directory.
      const second = new MakeReelJobStore({ dir });
      assert.equal(second.get('c1', done.id)?.status, 'done');
      assert.equal((second.get('c1', done.id)?.result?.body.run as { id: string }).id, 'r1');
      const interrupted = second.get('c2', stuck.id);
      assert.equal(interrupted?.status, 'error');
      assert.equal(interrupted?.result?.body.code, 'JOB_INTERRUPTED_RESTART');
      assert.match(String(interrupted?.result?.body.error), /interrupted by a server restart/i);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('temp cleanup expiry + size/disk guards', () => {
  it('sweep removes only expired allowlisted entries; fresh, other-prefix and symlink targets survive', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-sweep-'));
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-outside-'));
    try {
      const now = Date.now();
      const old = new Date(now - 48 * 60 * 60_000);
      const mk = (name: string, ageOld: boolean) => {
        const p = path.join(dir, name);
        fs.mkdirSync(p, { recursive: true });
        fs.writeFileSync(path.join(p, 'part-0'), 'x');
        if (ageOld) fs.utimesSync(p, old, old);
      };
      mk('staged-old.parts', true);
      mk('staged-fresh.parts', false);
      mk('keepme-old', true);
      fs.writeFileSync(path.join(outside, 'precious.txt'), 'keep');
      fs.symlinkSync(outside, path.join(dir, 'staged-link'));
      fs.lutimesSync(path.join(dir, 'staged-link'), old, old);

      const res = sweepExpiredTempEntries(dir, { prefixes: ['staged-'], now });
      assert.ok(res.removed.includes('staged-old.parts'));
      assert.ok(res.kept.includes('staged-fresh.parts'));
      assert.ok(fs.existsSync(path.join(dir, 'keepme-old')), 'non-allowlisted prefix untouched');
      assert.ok(fs.existsSync(path.join(outside, 'precious.txt')), 'symlink target never deleted');
      assert.ok(!fs.existsSync(path.join(dir, 'staged-link')), 'expired symlink itself removed');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  it('missing dir sweeps to empty, not an exception', () => {
    assert.deepEqual(
      sweepExpiredTempEntries(path.join(os.tmpdir(), 'proofcut-no-such-dir-xyz'), { prefixes: ['staged-'] }),
      { removed: [], kept: [], errors: [] }
    );
  });

  it('size cap, disk headroom and zero-size are plain labelled verdicts', () => {
    const max = 3 * 1024 ** 3;
    assert.equal(checkUploadCapacity({ sizeBytes: 0, maxBytes: max, freeBytes: 10 ** 12 }).status, 400);
    const tooBig = checkUploadCapacity({ sizeBytes: max + 1, maxBytes: max, freeBytes: 10 ** 12 });
    assert.equal(tooBig.status, 413);
    assert.match(tooBig.error!, /over the .* upload limit/);
    const noDisk = checkUploadCapacity({ sizeBytes: 500 * 1024 ** 2, maxBytes: max, freeBytes: 600 * 1024 ** 2 });
    assert.equal(noDisk.status, 507);
    assert.match(noDisk.error!, /Not enough server disk space/);
    assert.equal(
      checkUploadCapacity({ sizeBytes: 500 * 1024 ** 2, maxBytes: max, freeBytes: 10 ** 12 }).ok,
      true
    );
    // Batch 38: unknown free space is unmeasured, never unlimited —
    // Infinity/null/NaN free space blocks instead of passing ok.
    assert.equal(
      checkUploadCapacity({ sizeBytes: 1024, maxBytes: max, freeBytes: Number.POSITIVE_INFINITY }).ok,
      false
    );
    assert.equal(checkUploadCapacity({ sizeBytes: 1024, maxBytes: max, freeBytes: null }).status, 507);
    assert.equal(checkUploadCapacity({ sizeBytes: 1024, maxBytes: NaN, freeBytes: 10 ** 12 }).ok, false);
  });
});
