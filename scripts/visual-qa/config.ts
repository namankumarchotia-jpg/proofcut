/**
 * Visual QA harness — pure configuration and report formatting.
 *
 * ProofCut is a tab-state SPA (no URL routes), so a "screen" here is:
 * load the app, click the real nav control by its accessible label,
 * then verify a screen-specific marker is present before any screenshot
 * is taken. If the marker never appears the screen is reported as
 * unavailable/failed and NO image is written — a screenshot of the
 * wrong screen must never be labelled as the right one.
 *
 * This module has no I/O so config, naming and failure labelling are
 * unit-testable without a browser.
 */
import { join } from 'node:path';

export type ViewportId = 'desktop' | 'mobile';
export type ScreenId = 'home' | 'create' | 'approval' | 'editor';

export interface Viewport {
  id: ViewportId;
  label: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
  /** Emulate a touch phone (mobile bottom nav) vs the desktop sidebar. */
  mobile: boolean;
}

export const VIEWPORTS: Viewport[] = [
  { id: 'desktop', label: 'Desktop 1440×900', width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
  { id: 'mobile', label: 'Mobile 390×844', width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
];

/** How the harness proves it reached the intended screen before shooting. */
export type ScreenExpectation =
  | { kind: 'heading-prefix'; value: string }
  | { kind: 'text'; value: string }
  | { kind: 'aria-label-prefix'; value: string };

export type ScreenStep =
  /** Click a primary-nav button; labels differ between sidebar and bottom nav. */
  | { type: 'click-nav'; desktopLabel: string; mobileLabel: string }
  /** Click a visible button/tab whose text contains this string. */
  | { type: 'click-text'; text: string }
  /** Click the first draft card if one exists (editor needs a selected draft). */
  | { type: 'click-first-draft-if-present' }
  /** Scroll an element into view so the shot frames it, not the page top. */
  | { type: 'scroll-to-aria'; ariaLabelPrefix: string };

export interface Screen {
  id: ScreenId;
  label: string;
  steps: ScreenStep[];
  expect: ScreenExpectation;
  /**
   * Optional screens depend on workspace data (a draft with scenes).
   * When the data is absent they are labelled "unavailable", never faked
   * with a shot of some other screen.
   */
  optional?: boolean;
  unavailableReason?: string;
  /** Extra honesty note recorded in the report for this screen. */
  note?: string;
}

export const SCREENS: Screen[] = [
  {
    id: 'home',
    label: 'Home',
    steps: [],
    expect: { kind: 'heading-prefix', value: 'What do you want to make' },
  },
  {
    id: 'create',
    label: 'Create',
    steps: [{ type: 'click-nav', desktopLabel: 'Create from a topic', mobileLabel: 'Create' }],
    expect: { kind: 'aria-label-prefix', value: 'Your recipe — check before you generate' },
  },
  {
    id: 'approval',
    label: 'Approval',
    steps: [
      { type: 'click-nav', desktopLabel: 'Your videos & drafts', mobileLabel: 'Drafts' },
      { type: 'click-text', text: 'Turn my video into a reel' },
    ],
    expect: { kind: 'heading-prefix', value: 'Your videos & drafts' },
    note: 'Approval surface (upload/drafts queue). Approve/Reject controls only render when a draft is waiting; the report records whether an Approve button was present.',
  },
  {
    id: 'editor',
    label: 'Editor',
    steps: [
      { type: 'click-nav', desktopLabel: 'Create from a topic', mobileLabel: 'Create' },
      { type: 'click-first-draft-if-present' },
      { type: 'scroll-to-aria', ariaLabelPrefix: 'Timeline editor' },
    ],
    expect: { kind: 'aria-label-prefix', value: 'Timeline editor' },
    optional: true,
    unavailableReason:
      'No draft with scenes in this workspace, so the timeline editor does not render. Generate or open a draft first, then re-run.',
  },
];

export function screenById(id: string): Screen | undefined {
  return SCREENS.find((s) => s.id === id);
}

export function viewportById(id: string): Viewport | undefined {
  return VIEWPORTS.find((v) => v.id === id);
}

/** Local calendar date as YYYY-MM-DD (matches existing snapshot naming). */
export function snapshotDate(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Snapshot file name, e.g. 2026-12-11-visualqa-home-desktop.png.
 * The `visualqa` infix keeps harness shots distinct from Figma frames
 * and hand-labelled snapshots in the same directory.
 */
export function snapshotFileName(date: string, screen: ScreenId, viewport: ViewportId): string {
  return `${date}-visualqa-${screen}-${viewport}.png`;
}

export function reportFileName(date: string): string {
  return `${date}-visualqa-report.md`;
}

/**
 * Never overwrite an earlier snapshot: name.png, name-2.png, name-3.png…
 * `exists` is injected so this stays pure/testable.
 */
export function uniqueFileName(fileName: string, exists: (name: string) => boolean): string {
  if (!exists(fileName)) return fileName;
  const dot = fileName.lastIndexOf('.');
  const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot > 0 ? fileName.slice(dot) : '';
  for (let n = 2; ; n += 1) {
    const candidate = `${stem}-${n}${ext}`;
    if (!exists(candidate)) return candidate;
  }
}

export interface SnapshotDirInput {
  /** --out flag, highest precedence. */
  flag?: string;
  /** PROOFCUT_SNAPSHOTS_DIR env var. */
  env?: string;
  repoRoot: string;
  exists: (path: string) => boolean;
}

/**
 * Where snapshots land: explicit flag > env var > a sibling `snapshots/`
 * directory when one already exists (the distillation workspace layout,
 * where Shiv's snapshots live next to the clone) > `<repo>/snapshots`
 * (gitignored) for a standalone clone.
 */
export function resolveSnapshotDir(input: SnapshotDirInput): string {
  if (input.flag) return input.flag;
  if (input.env) return input.env;
  const sibling = join(input.repoRoot, '..', 'snapshots');
  if (input.exists(sibling)) return sibling;
  return join(input.repoRoot, 'snapshots');
}

export interface VisualQaOptions {
  url: string;
  outDir?: string;
  screens: Screen[];
  viewports: Viewport[];
  fullPage: boolean;
  timeoutMs: number;
  help: boolean;
}

export const DEFAULT_URL = 'http://127.0.0.1:3000';
export const DEFAULT_TIMEOUT_MS = 15_000;

function parseIdList<T extends { id: string }>(
  value: string,
  all: T[],
  flag: string,
): T[] {
  const picked: T[] = [];
  for (const raw of value.split(',')) {
    const id = raw.trim();
    if (!id) continue;
    const found = all.find((item) => item.id === id);
    if (!found) {
      throw new Error(
        `Unknown ${flag} value "${id}". Valid: ${all.map((i) => i.id).join(', ')}`,
      );
    }
    if (!picked.includes(found)) picked.push(found);
  }
  if (picked.length === 0) throw new Error(`${flag} needs at least one value`);
  return picked;
}

export function parseArgs(argv: string[]): VisualQaOptions {
  const options: VisualQaOptions = {
    url: DEFAULT_URL,
    screens: [...SCREENS],
    viewports: [...VIEWPORTS],
    fullPage: false,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new Error(`${arg} needs a value`);
      }
      i += 1;
      return value;
    };
    switch (arg) {
      case '--help':
      case '-h':
        options.help = true;
        break;
      case '--url':
        options.url = next();
        break;
      case '--out':
        options.outDir = next();
        break;
      case '--screens':
        options.screens = parseIdList(next(), SCREENS, '--screens');
        break;
      case '--viewports':
        options.viewports = parseIdList(next(), VIEWPORTS, '--viewports');
        break;
      case '--full-page':
        options.fullPage = true;
        break;
      case '--timeout-ms': {
        const value = Number(next());
        if (!Number.isFinite(value) || value < 1000) {
          throw new Error('--timeout-ms must be a number of at least 1000');
        }
        options.timeoutMs = value;
        break;
      }
      default:
        throw new Error(`Unknown argument "${arg}". Run with --help for usage.`);
    }
  }
  let parsed: URL;
  try {
    parsed = new URL(options.url);
  } catch {
    throw new Error(`--url "${options.url}" is not a valid URL`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`--url must be http(s), got "${options.url}"`);
  }
  return options;
}

export const USAGE = `ProofCut visual QA harness — real headless-browser screenshots, never faked.

Usage: npm run qa:visual -- [options]

  --url <url>          App URL (default ${DEFAULT_URL}; start it with: npm run dev)
  --out <dir>          Snapshot directory (default: $PROOFCUT_SNAPSHOTS_DIR,
                       else ../snapshots if it exists, else ./snapshots)
  --screens <list>     Comma list: home,create,approval,editor (default all)
  --viewports <list>   Comma list: desktop,mobile (default both)
  --full-page          Capture beyond the viewport instead of viewport only
  --timeout-ms <n>     Per-screen wait budget (default ${DEFAULT_TIMEOUT_MS})
  --help               This text

Browser: uses an installed Chrome/Chromium via the DevTools protocol —
no extra dependency. Set PROOFCUT_CHROME_PATH to point at a specific
binary. With no browser (or no reachable app) the run is labelled
NOT RUN, writes only the report, and exits 2. Partial capture exits 1,
full capture exits 0.`;

/* ------------------------------------------------------------------ */
/* Report                                                              */
/* ------------------------------------------------------------------ */

export type CaptureStatus = 'captured' | 'unavailable' | 'failed';

export interface CaptureResult {
  screen: ScreenId;
  viewport: ViewportId;
  status: CaptureStatus;
  /** File name only (inside the snapshot dir); present iff captured. */
  file?: string;
  bytes?: number;
  note?: string;
  error?: string;
}

export type RunStatus = 'complete' | 'partial' | 'not-run';

export interface VisualQaReport {
  date: string;
  url: string;
  snapshotDir: string;
  /** Browser binary used, or null when none was found. */
  browser: string | null;
  status: RunStatus;
  /** Labelled reasons when status is not-run (may be several). */
  notRunReasons: string[];
  results: CaptureResult[];
}

export function runStatusFor(results: CaptureResult[]): RunStatus {
  if (results.length > 0 && results.every((r) => r.status === 'captured')) return 'complete';
  return 'partial';
}

export function exitCodeFor(status: RunStatus): number {
  return status === 'complete' ? 0 : status === 'partial' ? 1 : 2;
}

/**
 * Defect-list template appended to every report: one checklist block per
 * captured shot (fill in by eye — the harness does not judge design),
 * plus an explicit line for anything not captured so gaps stay visible.
 */
export function defectListTemplate(results: CaptureResult[]): string {
  const lines: string[] = [
    '## Defect list (fill in by eye — the harness captures, it does not judge)',
    '',
    'Severity: P0 broken/unusable · P1 clearly wrong · P2 polish.',
    '',
  ];
  if (results.length === 0) {
    lines.push('- [ ] No screenshots were captured this run — nothing to review. Fix the NOT RUN reason above and re-run.', '');
    return lines.join('\n');
  }
  for (const r of results) {
    if (r.status === 'captured') {
      lines.push(
        `### ${r.screen} / ${r.viewport} — ${r.file}`,
        '',
        '- [ ] Layout: no overlap, clipping, horizontal scroll or dead space',
        '- [ ] Text: readable sizes/contrast, no truncation of key labels',
        '- [ ] Controls: primary action obvious, tap targets ≥ 44px on mobile',
        '- [ ] States: empty/loading/error copy honest, no invented numbers',
        '- [ ] Defects found (severity + what + where): _none yet_',
        '',
      );
    } else {
      lines.push(
        `### ${r.screen} / ${r.viewport} — NOT CAPTURED (${r.status})`,
        '',
        `- Reason: ${r.error ?? r.note ?? 'not recorded'}`,
        '- [ ] Re-run once the reason is fixed; do not sign off this screen from another shot',
        '',
      );
    }
  }
  return lines.join('\n');
}

export function formatReport(report: VisualQaReport): string {
  const lines: string[] = [
    `# Visual QA report — ${report.date}`,
    '',
    `- App URL: ${report.url}`,
    `- Snapshot dir: ${report.snapshotDir}`,
    `- Browser: ${report.browser ?? 'none found'}`,
    `- Result: **${report.status === 'not-run' ? 'NOT RUN' : report.status.toUpperCase()}**`,
    '',
  ];
  if (report.status === 'not-run') {
    lines.push(
      'No screenshots were taken. Nothing in this report is a visual check of the app.',
      '',
      'Why it did not run:',
      ...report.notRunReasons.map((r) => `- ${r}`),
      '',
    );
  }
  if (report.results.length > 0) {
    lines.push('| Screen | Viewport | Status | File | Notes |', '|---|---|---|---|---|');
    for (const r of report.results) {
      const notes = [r.note, r.error].filter(Boolean).join(' ') || '—';
      lines.push(
        `| ${r.screen} | ${r.viewport} | ${r.status} | ${r.file ?? '—'} | ${notes.replace(/\|/g, '\\|')} |`,
      );
    }
    lines.push('');
  }
  lines.push(defectListTemplate(report.results));
  return lines.join('\n');
}
