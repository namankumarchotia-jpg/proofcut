// Batch 30 — test-server leak regression tests.
// Boots the real server through the harness, stops it, and proves
// the whole process group (supervisor + tsx + server) is dead —
// the orphaned `tsx server.ts` leak that OOM-killed suite runs.
// Also pins the supervisor parent-death watchdog: when the parent
// process disappears (runner SIGKILL/OOM, no teardown runs), the
// supervisor kills its group instead of leaking the server.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { liveTestServerGroups, startTestServer } from './serverHarness';

const groupAlive = (pid: number): boolean => {
  try {
    process.kill(-pid, 0);
    return true;
  } catch {
    return false;
  }
};
const pidAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const waitFor = async (fn: () => boolean, timeoutMs: number): Promise<boolean> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return fn();
};

describe('batch30 server harness leak fix', () => {
  it('stop() group-kills supervisor+tsx+server; idempotent; no orphan', { timeout: 90_000 }, async () => {
    const h = await startTestServer();
    assert.ok(h.pid > 0);
    assert.equal(groupAlive(h.pid), true);
    assert.equal((await h.call('GET', '/api/health/live')).status, 200);
    await h.stop();
    assert.equal(await waitFor(() => !groupAlive(h.pid), 5_000), true,
      'process group must be dead after stop()');
    assert.equal(pidAlive(h.pid), false);
    assert.equal(liveTestServerGroups().includes(h.pid), false);
    await h.stop(); // idempotent second stop
  });

  it('supervisor kills its group when the parent process dies', { timeout: 30_000 }, async () => {
    // A short-lived fake "test runner" parent.
    const parent = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60_000)'], {
      stdio: 'ignore',
    });
    assert.ok(parent.pid);
    const supervisor = spawn(
      process.execPath,
      [
        path.join(import.meta.dirname, 'serverSupervisor.mjs'),
        String(parent.pid),
        process.execPath,
        '-e',
        'setTimeout(() => {}, 60_000)',
      ],
      { stdio: 'ignore', detached: true },
    );
    assert.ok(supervisor.pid);
    try {
      assert.equal(groupAlive(supervisor.pid), true);
      // Simulate the runner dying without teardown (SIGKILL).
      parent.kill('SIGKILL');
      assert.equal(
        await waitFor(() => !groupAlive(supervisor.pid!), 5_000),
        true,
        'supervisor must reap its group after parent death',
      );
    } finally {
      try { process.kill(-supervisor.pid, 'SIGKILL'); } catch { /* reaped */ }
      try { parent.kill('SIGKILL'); } catch { /* dead */ }
    }
  });
});
