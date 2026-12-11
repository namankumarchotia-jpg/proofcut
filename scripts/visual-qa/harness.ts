/**
 * Visual QA orchestration with injected dependencies, so the failure
 * modes (no browser, app unreachable, screen unavailable) are testable
 * without a real browser — and a test double can never leak into a real
 * run: run.ts wires the real CDP session, tests wire fakes explicitly.
 */
import { join } from 'node:path';
import {
  exitCodeFor,
  formatReport,
  reportFileName,
  runStatusFor,
  snapshotDate,
  snapshotFileName,
  uniqueFileName,
  type CaptureResult,
  type Screen,
  type Viewport,
  type VisualQaOptions,
  type VisualQaReport,
} from './config';
import { ScreenUnavailableError, type BrowserSearch, type BrowserSession } from './cdp';

export interface HarnessDeps {
  findBrowser: () => BrowserSearch;
  /** True when something HTTP answers at the URL (any status counts). */
  probeUrl: (url: string) => Promise<boolean>;
  openSession: (binary: string) => Promise<BrowserSession>;
  mkdir: (dir: string) => void;
  exists: (path: string) => boolean;
  writeFile: (path: string, data: string | Buffer) => void;
  now: () => Date;
  log: (line: string) => void;
}

export interface HarnessOutcome {
  report: VisualQaReport;
  reportPath: string;
  exitCode: number;
}

export async function runVisualQa(
  options: VisualQaOptions,
  snapshotDir: string,
  deps: HarnessDeps,
): Promise<HarnessOutcome> {
  const date = snapshotDate(deps.now());
  const notRunReasons: string[] = [];

  const search = deps.findBrowser();
  if (!search.binary) {
    notRunReasons.push(
      search.explicitMissing
        ? `PROOFCUT_CHROME_PATH/CHROME_PATH points at "${search.explicitMissing}", which does not exist. Fix the path or unset it.`
        : 'No headless browser found. Install Chrome or Chromium, or set PROOFCUT_CHROME_PATH to an existing Chrome/Chromium binary. ' +
            `Searched ${search.searched.length} locations (PATH + common install paths). No screenshot library is bundled, by design.`,
    );
  }
  if (!(await deps.probeUrl(options.url))) {
    notRunReasons.push(
      `App not reachable at ${options.url}. Start it first (npm run dev) or pass --url.`,
    );
  }

  deps.mkdir(snapshotDir);

  if (notRunReasons.length > 0) {
    const report: VisualQaReport = {
      date,
      url: options.url,
      snapshotDir,
      browser: search.binary,
      status: 'not-run',
      notRunReasons,
      results: [],
    };
    const reportPath = writeReport(report, deps);
    deps.log(`VISUAL QA: NOT RUN — no screenshots taken.`);
    for (const reason of notRunReasons) deps.log(`  - ${reason}`);
    deps.log(`Report (labelled NOT RUN, with defect-list template): ${reportPath}`);
    return { report, reportPath, exitCode: exitCodeFor(report.status) };
  }

  const results: CaptureResult[] = [];
  const session = await deps.openSession(search.binary!);
  try {
    for (const viewport of options.viewports) {
      for (const screen of options.screens) {
        results.push(await captureOne(screen, viewport, options, snapshotDir, date, session, deps));
      }
    }
  } finally {
    await session.close();
  }

  const report: VisualQaReport = {
    date,
    url: options.url,
    snapshotDir,
    browser: search.binary,
    status: runStatusFor(results),
    notRunReasons: [],
    results,
  };
  const reportPath = writeReport(report, deps);
  for (const r of results) {
    deps.log(
      r.status === 'captured'
        ? `captured  ${r.screen}/${r.viewport} -> ${r.file} (${r.bytes} bytes)`
        : `${r.status}  ${r.screen}/${r.viewport} — ${r.error ?? r.note ?? ''}`,
    );
  }
  deps.log(`VISUAL QA: ${report.status.toUpperCase()} — report: ${reportPath}`);
  return { report, reportPath, exitCode: exitCodeFor(report.status) };
}

async function captureOne(
  screen: Screen,
  viewport: Viewport,
  options: VisualQaOptions,
  snapshotDir: string,
  date: string,
  session: BrowserSession,
  deps: HarnessDeps,
): Promise<CaptureResult> {
  try {
    const { png, note } = await session.capture(screen, viewport, options.url, {
      fullPage: options.fullPage,
      timeoutMs: options.timeoutMs,
    });
    const file = uniqueFileName(snapshotFileName(date, screen.id, viewport.id), (name) =>
      deps.exists(join(snapshotDir, name)),
    );
    deps.writeFile(join(snapshotDir, file), png);
    return { screen: screen.id, viewport: viewport.id, status: 'captured', file, bytes: png.length, note };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      screen: screen.id,
      viewport: viewport.id,
      status: err instanceof ScreenUnavailableError ? 'unavailable' : 'failed',
      error: message,
    };
  }
}

function writeReport(report: VisualQaReport, deps: HarnessDeps): string {
  const file = uniqueFileName(reportFileName(report.date), (name) =>
    deps.exists(join(report.snapshotDir, name)),
  );
  const path = join(report.snapshotDir, file);
  deps.writeFile(path, formatReport(report));
  return path;
}
