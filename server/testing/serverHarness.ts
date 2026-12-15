// Subprocess server harness (Claude Fix 1A; batch 30 leak fix).
// server.ts keeps app/bind/rateLimiter as locals inside startServer(),
// so route-level tests boot the real server as a subprocess in a temp
// cwd instead of exporting createApp() (a ~4,600-line diff). Each
// harness gets an isolated data/ tree and an ephemeral loopback port.
//
// Batch 30 leak fix — suite runs leaked ~30 orphaned `tsx server.ts`
// processes (~120MB each). Every server now boots under
// serverSupervisor.mjs in its own process group:
//  - stop() group-kills supervisor + tsx + server and AWAITS exit
//    (idempotent; safe in after()/finally, sync callers still get
//    the kill initiated immediately);
//  - a process-exit/signal registry group-kills every live harness
//    when the test process ends or is interrupted;
//  - the supervisor polls this process's pid and kills its group
//    if the test process dies without running handlers (timeout
//    SIGKILL / OOM) — the path no after() hook can cover;
//  - boot and call() carry timeouts so a hung server fails the
//    test instead of hanging the suite into a runner kill.
import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface ServerHarness {
  base: string;
  tmp: string;
  port: number;
  /** Supervisor pid (= process-group id) for orphan checks. */
  pid: number;
  /** Combined stdout+stderr so far (boot warnings are assertable). */
  log: () => string;
  call: (method: string, p: string, opts?: {
    token?: string;
    headers?: Record<string, string>;
    body?: unknown;
    timeoutMs?: number;
  }) => Promise<{ status: number; json: any; text: string; headers: Headers }>;
  /**
   * Group-kill the server and await its exit. Idempotent. Callers
   * that cannot await still get the kill initiated synchronously.
   */
  stop: () => Promise<void>;
}

const liveGroups = new Set<number>();
let handlersInstalled = false;

function killGroup(pid: number | undefined) {
  if (!pid) return;
  try { process.kill(-pid, 'SIGKILL'); } catch { /* already gone */ }
  try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
}

function installExitHandlers() {
  if (handlersInstalled) return;
  handlersInstalled = true;
  // Normal end / uncaught throw: reap every live harness group.
  process.on('exit', () => {
    for (const pid of liveGroups) killGroup(pid);
  });
  // Interrupt/terminate: reap, then exit with the conventional
  // code instead of leaving detached servers behind.
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]] as const) {
    process.on(signal, () => {
      for (const pid of liveGroups) killGroup(pid);
      process.exit(code);
    });
  }
}

async function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const a = srv.address() as net.AddressInfo;
      srv.close(() => resolve(a.port));
    });
  });
}

const BOOT_TIMEOUT_MS = 60_000;
const CALL_TIMEOUT_MS = 30_000;

export async function startTestServer(env: Record<string, string> = {}): Promise<ServerHarness> {
  installExitHandlers();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-harness-'));
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const repo = path.resolve(import.meta.dirname, '..', '..');
  const proc: ChildProcess = spawn(
    process.execPath,
    [
      path.join(repo, 'server', 'testing', 'serverSupervisor.mjs'),
      String(process.pid),
      path.join(repo, 'node_modules', '.bin', 'tsx'),
      path.join(repo, 'server.ts'),
    ],
    {
      cwd: tmp,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: String(port),
        // Isolate from any identity/token config in the outer env.
        PROOFCUT_USER_TOKENS: '',
        PROOFCUT_WORKSPACE_MEMBERS: '',
        PROOFCUT_API_TOKEN: '',
        PROOFCUT_REQUIRE_API_TOKEN: '',
        PROOFCUT_ALLOW_UNAUTHENTICATED_API: '',
        PROOFCUT_DESKTOP: '',
        ...env,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true, // own process group so stop() kills supervisor + tsx + server
    },
  );
  if (proc.pid) liveGroups.add(proc.pid);
  let bootLog = '';
  proc.stdout?.on('data', (d) => { bootLog += d; });
  proc.stderr?.on('data', (d) => { bootLog += d; });

  let exited = false;
  const exitPromise = new Promise<void>((resolve) => {
    proc.once('exit', () => {
      exited = true;
      if (proc.pid) liveGroups.delete(proc.pid);
      resolve();
    });
    proc.once('error', () => {
      exited = true;
      if (proc.pid) liveGroups.delete(proc.pid);
      resolve();
    });
  });

  let stopPromise: Promise<void> | null = null;
  const stop = (): Promise<void> => {
    if (!stopPromise) {
      // Kill initiated synchronously; the promise resolves only
      // once the group leader is actually dead (bounded wait, then
      // a second kill), so an awaited stop proves no orphan.
      killGroup(proc.pid);
      stopPromise = (async () => {
        const deadline = Date.now() + 5_000;
        while (!exited && Date.now() < deadline) {
          await Promise.race([
            exitPromise,
            new Promise((r) => setTimeout(r, 100)),
          ]);
          if (!exited) killGroup(proc.pid);
        }
        if (proc.pid) liveGroups.delete(proc.pid);
        fs.rmSync(tmp, { recursive: true, force: true });
      })();
    }
    return stopPromise;
  };

  const bootDeadline = Date.now() + BOOT_TIMEOUT_MS;
  let up = false;
  while (!up && !exited && Date.now() < bootDeadline) {
    try {
      const r = await fetch(base + '/api/health/live', {
        signal: AbortSignal.timeout(2_000),
      });
      up = r.ok;
    } catch { /* booting */ }
    if (!up) await new Promise((r) => setTimeout(r, 300));
  }
  if (!up) {
    await stop();
    throw new Error(
      `test server did not boot${exited ? ' (process exited)' : ` within ${BOOT_TIMEOUT_MS}ms`}: ` +
        bootLog.slice(-2000),
    );
  }
  return {
    base, tmp, port,
    pid: proc.pid ?? -1,
    log: () => bootLog,
    async call(method, p, opts = {}) {
      const r = await fetch(base + p, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
          ...(opts.headers ?? {}),
        },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        signal: AbortSignal.timeout(opts.timeoutMs ?? CALL_TIMEOUT_MS),
      });
      const text = await r.text();
      let json: any = null;
      try { json = JSON.parse(text); } catch { /* file body */ }
      return { status: r.status, json, text, headers: r.headers };
    },
    stop,
  };
}

/** Live harness process-group ids (orphan assertions in tests). */
export function liveTestServerGroups(): number[] {
  return [...liveGroups];
}
