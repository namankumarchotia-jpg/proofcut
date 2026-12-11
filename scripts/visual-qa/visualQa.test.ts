import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import {
  SCREENS,
  VIEWPORTS,
  defectListTemplate,
  exitCodeFor,
  formatReport,
  parseArgs,
  reportFileName,
  resolveSnapshotDir,
  runStatusFor,
  snapshotDate,
  snapshotFileName,
  uniqueFileName,
  type VisualQaReport,
} from './config';
import { ScreenUnavailableError, findBrowserBinary, isPng, markerExpression } from './cdp';
import { runVisualQa, type HarnessDeps } from './harness';

describe('visual QA config', () => {
  it('covers Home/Create/Approval/Editor on desktop and mobile', () => {
    assert.deepEqual(SCREENS.map((s) => s.id), ['home', 'create', 'approval', 'editor']);
    assert.deepEqual(VIEWPORTS.map((v) => v.id), ['desktop', 'mobile']);
    const mobile = VIEWPORTS.find((v) => v.id === 'mobile')!;
    assert.equal(mobile.mobile, true);
    assert.ok(mobile.width < 500, 'mobile viewport is phone-width');
    const desktop = VIEWPORTS.find((v) => v.id === 'desktop')!;
    assert.ok(desktop.width >= 1024, 'desktop viewport shows the sidebar nav');
  });

  it('nav labels match the app sidebar and bottom-nav wording', () => {
    const nav = (id: string) =>
      SCREENS.find((s) => s.id === id)!.steps.find((s) => s.type === 'click-nav');
    assert.deepEqual(nav('create'), { type: 'click-nav', desktopLabel: 'Create from a topic', mobileLabel: 'Create' });
    assert.deepEqual(nav('approval'), { type: 'click-nav', desktopLabel: 'Your videos & drafts', mobileLabel: 'Drafts' });
    assert.equal(nav('home'), undefined, 'Home is the landing screen, no click needed');
  });

  it('editor is optional/data-dependent, the rest are not', () => {
    assert.equal(SCREENS.find((s) => s.id === 'editor')!.optional, true);
    assert.match(SCREENS.find((s) => s.id === 'editor')!.unavailableReason!, /No draft/);
    for (const s of SCREENS.filter((s) => s.id !== 'editor')) assert.notEqual(s.optional, true);
  });

  it('every screen has a marker to verify before shooting', () => {
    for (const s of SCREENS) {
      assert.ok(s.expect.value.length > 0, s.id);
      assert.match(markerExpression(s), /document\./);
    }
  });
});

describe('snapshot naming and paths', () => {
  it('names shots date-visualqa-screen-viewport.png', () => {
    assert.equal(snapshotFileName('2026-12-11', 'home', 'desktop'), '2026-12-11-visualqa-home-desktop.png');
    assert.equal(snapshotFileName('2026-12-11', 'editor', 'mobile'), '2026-12-11-visualqa-editor-mobile.png');
    assert.equal(reportFileName('2026-12-11'), '2026-12-11-visualqa-report.md');
    assert.equal(snapshotDate(new Date(2026, 11, 11, 23, 59)), '2026-12-11');
    assert.equal(snapshotDate(new Date(2027, 0, 5)), '2027-01-05');
  });

  it('never overwrites an earlier snapshot', () => {
    const taken = new Set(['a.png', 'a-2.png']);
    assert.equal(uniqueFileName('a.png', (n) => taken.has(n)), 'a-3.png');
    assert.equal(uniqueFileName('b.png', (n) => taken.has(n)), 'b.png');
  });

  it('snapshot dir precedence: flag > env > existing sibling > repo snapshots', () => {
    const repoRoot = join('/work', 'repo-reviewfix');
    const sibling = join(repoRoot, '..', 'snapshots');
    const base = { repoRoot, exists: (p: string) => p === sibling };
    assert.equal(resolveSnapshotDir({ ...base, flag: '/tmp/shots', env: '/env/shots' }), '/tmp/shots');
    assert.equal(resolveSnapshotDir({ ...base, env: '/env/shots' }), '/env/shots');
    assert.equal(resolveSnapshotDir(base), sibling);
    assert.equal(
      resolveSnapshotDir({ repoRoot, exists: () => false }),
      join(repoRoot, 'snapshots'),
    );
  });
});

describe('argument parsing', () => {
  it('defaults to all screens/viewports at the local app URL', () => {
    const o = parseArgs([]);
    assert.equal(o.url, 'http://127.0.0.1:3000');
    assert.equal(o.screens.length, 4);
    assert.equal(o.viewports.length, 2);
    assert.equal(o.fullPage, false);
  });

  it('parses subsets and rejects typos loudly', () => {
    const o = parseArgs(['--screens', 'home,editor', '--viewports', 'mobile', '--full-page', '--out', '/tmp/x']);
    assert.deepEqual(o.screens.map((s) => s.id), ['home', 'editor']);
    assert.deepEqual(o.viewports.map((v) => v.id), ['mobile']);
    assert.equal(o.fullPage, true);
    assert.throws(() => parseArgs(['--screens', 'hom']), /Unknown --screens value "hom"/);
    assert.throws(() => parseArgs(['--viewports', 'tablet']), /Unknown --viewports/);
    assert.throws(() => parseArgs(['--url', 'not a url']), /not a valid URL/);
    assert.throws(() => parseArgs(['--bogus']), /Unknown argument/);
    assert.throws(() => parseArgs(['--out']), /needs a value/);
  });
});

describe('browser discovery', () => {
  it('explicit env path wins; a missing explicit path is a labelled failure, not a silent fallback', () => {
    const found = findBrowserBinary({
      env: { PROOFCUT_CHROME_PATH: '/opt/chrome', PATH: '/usr/bin' },
      exists: (p) => p === '/opt/chrome' || p === '/usr/bin/chromium',
    });
    assert.equal(found.binary, '/opt/chrome');

    const missing = findBrowserBinary({
      env: { PROOFCUT_CHROME_PATH: '/opt/nope', PATH: '/usr/bin' },
      exists: (p) => p === '/usr/bin/chromium',
    });
    assert.equal(missing.binary, null);
    assert.equal(missing.explicitMissing, '/opt/nope');
  });

  it('finds chromium on PATH and reports searched locations when absent', () => {
    const onPath = findBrowserBinary({
      env: { PATH: ['/a', '/b'].join(process.platform === 'win32' ? ';' : ':') },
      exists: (p) => p === join('/b', 'chromium'),
    });
    assert.equal(onPath.binary, join('/b', 'chromium'));

    const none = findBrowserBinary({ env: { PATH: '/a' }, exists: () => false });
    assert.equal(none.binary, null);
    assert.ok(none.searched.length > 5);
  });

  it('PNG magic check rejects non-image bytes', () => {
    assert.equal(isPng(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])), true);
    assert.equal(isPng(Buffer.from('<html>not a screenshot</html>')), false);
    assert.equal(isPng(Buffer.alloc(0)), false);
  });
});

/* In-memory harness deps: records every write so tests can prove that
 * failure modes write a report and zero PNGs. */
function fakeDeps(overrides: Partial<HarnessDeps> = {}) {
  const writes = new Map<string, string | Buffer>();
  const logs: string[] = [];
  const deps: HarnessDeps = {
    findBrowser: () => ({ binary: null, searched: ['/usr/bin/chromium'] }),
    probeUrl: async () => true,
    openSession: async () => {
      throw new Error('openSession must not be called in this test');
    },
    mkdir: () => {},
    exists: (p) => writes.has(p),
    writeFile: (path, data) => writes.set(path, data),
    now: () => new Date(2026, 11, 11, 12, 0),
    log: (line) => logs.push(line),
    ...overrides,
  };
  return { deps, writes, logs };
}

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

describe('harness failure modes (graceful, labelled, no fake shots)', () => {
  it('no browser: NOT RUN, exit 2, report only, zero PNGs', async () => {
    const { deps, writes, logs } = fakeDeps();
    const outcome = await runVisualQa(parseArgs([]), '/snaps', deps);
    assert.equal(outcome.report.status, 'not-run');
    assert.equal(outcome.exitCode, 2);
    assert.match(outcome.report.notRunReasons[0], /No headless browser found/);
    assert.match(outcome.report.notRunReasons[0], /PROOFCUT_CHROME_PATH/);
    assert.deepEqual([...writes.keys()], [join('/snaps', '2026-12-11-visualqa-report.md')]);
    const report = String(writes.get(outcome.reportPath));
    assert.match(report, /NOT RUN/);
    assert.match(report, /No screenshots were taken/);
    assert.doesNotMatch(report, /\.png/);
    assert.ok(logs.some((l) => l.includes('NOT RUN')));
  });

  it('app unreachable: NOT RUN with the start instruction', async () => {
    const { deps, writes } = fakeDeps({
      findBrowser: () => ({ binary: '/usr/bin/chromium', searched: [] }),
      probeUrl: async () => false,
    });
    const outcome = await runVisualQa(parseArgs([]), '/snaps', deps);
    assert.equal(outcome.exitCode, 2);
    assert.match(outcome.report.notRunReasons[0], /not reachable.*npm run dev/s);
    assert.equal([...writes.keys()].filter((k) => k.endsWith('.png')).length, 0);
  });

  it('both problems are reported together', async () => {
    const { deps } = fakeDeps({ probeUrl: async () => false });
    const outcome = await runVisualQa(parseArgs([]), '/snaps', deps);
    assert.equal(outcome.report.notRunReasons.length, 2);
  });
});

describe('harness capture run (test-double session)', () => {
  it('writes one PNG per screen/viewport plus report; unavailable editor = partial, exit 1', async () => {
    const { deps, writes } = fakeDeps({
      findBrowser: () => ({ binary: '/usr/bin/chromium', searched: [] }),
      openSession: async () => ({
        capture: async (screen) => {
          if (screen.id === 'editor') throw new ScreenUnavailableError('No draft with scenes');
          return { png: PNG_BYTES, note: screen.note };
        },
        close: async () => {},
      }),
    });
    const outcome = await runVisualQa(parseArgs([]), '/snaps', deps);
    assert.equal(outcome.report.status, 'partial');
    assert.equal(outcome.exitCode, 1);
    const pngs = [...writes.keys()].filter((k) => k.endsWith('.png')).sort();
    assert.deepEqual(pngs, [
      join('/snaps', '2026-12-11-visualqa-approval-desktop.png'),
      join('/snaps', '2026-12-11-visualqa-approval-mobile.png'),
      join('/snaps', '2026-12-11-visualqa-create-desktop.png'),
      join('/snaps', '2026-12-11-visualqa-create-mobile.png'),
      join('/snaps', '2026-12-11-visualqa-home-desktop.png'),
      join('/snaps', '2026-12-11-visualqa-home-mobile.png'),
    ]);
    const editor = outcome.report.results.filter((r) => r.screen === 'editor');
    assert.ok(editor.every((r) => r.status === 'unavailable' && r.file === undefined));
    const report = String(writes.get(outcome.reportPath));
    assert.match(report, /editor \| desktop \| unavailable/);
    assert.match(report, /NOT CAPTURED \(unavailable\)/);
  });

  it('all captured = complete, exit 0; re-run does not overwrite', async () => {
    const session = {
      capture: async () => ({ png: PNG_BYTES }),
      close: async () => {},
    };
    const { deps, writes } = fakeDeps({
      findBrowser: () => ({ binary: '/usr/bin/chromium', searched: [] }),
      openSession: async () => session,
    });
    const first = await runVisualQa(parseArgs(['--screens', 'home', '--viewports', 'desktop']), '/snaps', deps);
    assert.equal(first.report.status, 'complete');
    assert.equal(first.exitCode, 0);
    const second = await runVisualQa(parseArgs(['--screens', 'home', '--viewports', 'desktop']), '/snaps', deps);
    assert.equal(second.report.results[0].file, '2026-12-11-visualqa-home-desktop-2.png');
    assert.ok(writes.has(join('/snaps', '2026-12-11-visualqa-home-desktop.png')));
    assert.ok(writes.has(join('/snaps', '2026-12-11-visualqa-report-2.md')));
  });
});

describe('report and defect-list template', () => {
  it('defect template has a checklist per shot and flags gaps', () => {
    const template = defectListTemplate([
      { screen: 'home', viewport: 'desktop', status: 'captured', file: 'x.png' },
      { screen: 'editor', viewport: 'mobile', status: 'unavailable', error: 'No draft' },
    ]);
    assert.match(template, /## Defect list/);
    assert.match(template, /home \/ desktop — x\.png/);
    assert.match(template, /- \[ \] Layout:/);
    assert.match(template, /editor \/ mobile — NOT CAPTURED \(unavailable\)/);
    assert.match(template, /do not sign off this screen from another shot/);
    assert.match(defectListTemplate([]), /No screenshots were captured/);
  });

  it('status/exit-code mapping', () => {
    assert.equal(runStatusFor([{ screen: 'home', viewport: 'desktop', status: 'captured' }]), 'complete');
    assert.equal(runStatusFor([{ screen: 'home', viewport: 'desktop', status: 'failed' }]), 'partial');
    assert.equal(exitCodeFor('complete'), 0);
    assert.equal(exitCodeFor('partial'), 1);
    assert.equal(exitCodeFor('not-run'), 2);
  });

  it('NOT RUN report never claims a visual check happened', () => {
    const report: VisualQaReport = {
      date: '2026-12-11',
      url: 'http://127.0.0.1:3000',
      snapshotDir: '/snaps',
      browser: null,
      status: 'not-run',
      notRunReasons: ['No headless browser found.'],
      results: [],
    };
    const text = formatReport(report);
    assert.match(text, /\*\*NOT RUN\*\*/);
    assert.match(text, /Nothing in this report is a visual check/);
  });
});
