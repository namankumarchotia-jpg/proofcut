// Subprocess server harness (Claude Fix 1A).
// server.ts keeps app/bind/rateLimiter as locals inside startServer(),
// so route-level tests boot the real server as a subprocess in a temp
// cwd instead of exporting createApp() (a ~4,600-line diff). Each
// harness gets an isolated data/ tree and an ephemeral loopback port.
import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface ServerHarness {
  base: string;
  tmp: string;
  port: number;
  /** Combined stdout+stderr so far (boot warnings are assertable). */
  log: () => string;
  call: (method: string, p: string, opts?: {
    token?: string;
    headers?: Record<string, string>;
    body?: unknown;
  }) => Promise<{ status: number; json: any; text: string; headers: Headers }>;
  stop: () => void;
}

function killTree(proc: ChildProcess) {
  try { if (proc.pid) process.kill(-proc.pid, 'SIGKILL'); } catch { /* already gone */ }
  try { proc.kill('SIGKILL'); } catch { /* already gone */ }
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

export async function startTestServer(env: Record<string, string> = {}): Promise<ServerHarness> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-harness-'));
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const repo = path.resolve(import.meta.dirname, '..', '..');
  const proc: ChildProcess = spawn(
    path.join(repo, 'node_modules', '.bin', 'tsx'),
    [path.join(repo, 'server.ts')],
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
      detached: true, // own process group so stop() kills tsx + server
    },
  );
  let bootLog = '';
  proc.stdout?.on('data', (d) => { bootLog += d; });
  proc.stderr?.on('data', (d) => { bootLog += d; });
  let up = false;
  for (let i = 0; i < 200 && !up; i++) {
    try { const r = await fetch(base + '/api/health/live'); up = r.ok; } catch { /* booting */ }
    if (!up) await new Promise((r) => setTimeout(r, 300));
  }
  if (!up) {
    killTree(proc);
    fs.rmSync(tmp, { recursive: true, force: true });
    throw new Error('test server did not boot: ' + bootLog.slice(-2000));
  }
  return {
    base, tmp, port,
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
      });
      const text = await r.text();
      let json: any = null;
      try { json = JSON.parse(text); } catch { /* file body */ }
      return { status: r.status, json, text, headers: r.headers };
    },
    stop() {
      killTree(proc);
      fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
}
