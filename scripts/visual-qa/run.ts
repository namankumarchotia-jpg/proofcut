#!/usr/bin/env tsx
/**
 * CLI entry: npm run qa:visual -- [--url ...] [--out ...] [--screens ...]
 * See docs/visual-qa.md. Exit codes: 0 complete, 1 partial, 2 not run.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, resolveSnapshotDir, USAGE } from './config';
import { findBrowserBinary, openBrowserSession } from './cdp';
import { runVisualQa } from './harness';

async function probeUrl(url: string): Promise<boolean> {
  try {
    // Any HTTP answer means a server is up; screen markers then verify
    // it is actually ProofCut. Only a connection failure blocks the run.
    await fetch(url, { signal: AbortSignal.timeout(5_000), redirect: 'manual' });
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<number> {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    console.error('\n' + USAGE);
    return 2;
  }
  if (options.help) {
    console.log(USAGE);
    return 0;
  }

  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const snapshotDir = resolveSnapshotDir({
    flag: options.outDir ? resolve(options.outDir) : undefined,
    env: process.env.PROOFCUT_SNAPSHOTS_DIR,
    repoRoot,
    exists: existsSync,
  });

  const outcome = await runVisualQa(options, snapshotDir, {
    findBrowser: () => findBrowserBinary({ env: process.env, exists: existsSync }),
    probeUrl,
    openSession: openBrowserSession,
    mkdir: (dir) => mkdirSync(dir, { recursive: true }),
    exists: existsSync,
    writeFile: (path, data) => writeFileSync(path, data),
    now: () => new Date(),
    log: (line) => console.log(line),
  });
  return outcome.exitCode;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`VISUAL QA: FAILED — ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
