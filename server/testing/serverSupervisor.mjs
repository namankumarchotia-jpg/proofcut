// Batch 30 — test-server supervisor (leak fix).
//
// Why this exists: suite runs leaked ~30 orphaned `tsx server.ts`
// processes (~120MB each, OOM-killing renders/tsc). Two leak paths:
//  1. A test spawning tsx without its own process group and killing
//     only the tsx wrapper — the real server (tsx's child) survives.
//  2. The test runner itself dying (timeout kill, OOM, SIGKILL)
//     before any after()/finally teardown runs. A detached server
//     then has no parent left to kill it, by design.
//
// The harness spawns this supervisor in its own process group; the
// supervisor spawns the real command in the SAME group, so the
// harness group-kill takes supervisor + tsx + server together. The
// supervisor also polls the test process pid: if the test process
// disappears for any reason (including SIGKILL, where no exit
// handler can run), the supervisor kills its whole group — itself
// included — so no server outlives the suite.
//
// Usage: node serverSupervisor.mjs <parentPid> <command> [args...]
// Env/cwd/stdio are inherited from the harness spawn.
import { spawn } from 'node:child_process';

const [parentPidRaw, command, ...args] = process.argv.slice(2);
const parentPid = Number(parentPidRaw);

if (!Number.isInteger(parentPid) || parentPid <= 0 || !command) {
  console.error('serverSupervisor: usage <parentPid> <command> [args...]');
  process.exit(2);
}

const child = spawn(command, args, {
  cwd: process.cwd(),
  env: process.env,
  stdio: 'inherit',
  // Same process group as the supervisor (the harness made the
  // supervisor a group leader): one group-kill reaps everything.
  detached: false,
});

let exiting = false;
function killGroupAndExit(code) {
  if (exiting) return;
  exiting = true;
  try {
    // Negative pid = whole process group, supervisor included.
    process.kill(-process.pid, 'SIGKILL');
  } catch {
    try { child.kill('SIGKILL'); } catch { /* already gone */ }
    process.exit(code);
  }
}

// Parent-death watchdog: the only teardown that survives the test
// runner being SIGKILLed. 250ms poll; kill(pid, 0) probes existence
// without signalling. PID reuse inside a test run is not a practical
// concern, and the worst case is the server living until the reused
// pid exits — still bounded, never the old unbounded leak.
const watchdog = setInterval(() => {
  try {
    process.kill(parentPid, 0);
  } catch {
    killGroupAndExit(1);
  }
}, 250);
watchdog.unref?.();

for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
  process.on(signal, () => killGroupAndExit(1));
}

child.on('error', (err) => {
  console.error(`serverSupervisor: failed to spawn ${command}: ${err.message}`);
  killGroupAndExit(1);
});
child.on('exit', (code, signal) => {
  if (exiting) return;
  exiting = true;
  clearInterval(watchdog);
  process.exit(signal ? 1 : (code ?? 1));
});
