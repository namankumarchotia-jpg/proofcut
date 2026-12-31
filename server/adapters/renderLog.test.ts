import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  EXPERIMENT_LOG_COLUMNS,
  appendRenderLog,
  buildExperimentLogAppend,
  formatExperimentLogRow,
} from './renderLog';
import { parseCsv } from './csv';

const ENABLED = { PROOFCUT_ADAPTER_RENDER_LOG: '1' };

const RECORD = {
  date: '2026-12-31',
  project: 'ProofCut',
  platform: 'Instagram',
  format: 'talking-head',
  hookType: 'curiosity',
  hookText: 'Paisa, bina soche? Yeh galti mat karo',
  scriptSource: 'own',
  captionMode: 'word-by-word',
  musicSource: 'Meta Sound Collection',
  toolsUsed: ['ProofCut', 'ffmpeg QA gate'],
  qaPass: true,
  scoreOutOf10: 7.5,
  notes: 'first adapter-logged render',
};

describe('renderLog row formatting', () => {
  it('formats a row in exact experiment-log column order, escaping commas', () => {
    const row = formatExperimentLogRow(RECORD);
    const cells = parseCsv(row)[0];
    assert.equal(cells.length, EXPERIMENT_LOG_COLUMNS.length);
    const byColumn = Object.fromEntries(
      EXPERIMENT_LOG_COLUMNS.map((column, index) => [column, cells[index]]),
    );
    assert.equal(byColumn.date, '2026-12-31');
    assert.equal(byColumn.hook_text, 'Paisa, bina soche? Yeh galti mat karo');
    assert.equal(byColumn.tools_used, 'ProofCut; ffmpeg QA gate');
    assert.equal(byColumn.qa_pass, 'yes');
    assert.equal(byColumn.score_out_of_10, '7.5');
    assert.equal(byColumn.views, '', 'unknown metrics stay empty, never invented');
  });

  it('qaPass false logs "no"; omitted QA stays empty', () => {
    const cellsOf = (record: Parameters<typeof formatExperimentLogRow>[0]) =>
      parseCsv(formatExperimentLogRow(record))[0];
    const qaIndex = EXPERIMENT_LOG_COLUMNS.indexOf('qa_pass');
    assert.equal(cellsOf({ qaPass: false })[qaIndex], 'no');
    assert.equal(cellsOf({})[qaIndex], '');
  });
});

describe('renderLog append', () => {
  it('creates header + row for an empty log, then appends cleanly', () => {
    const first = buildExperimentLogAppend('', RECORD);
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.ok(first.text.startsWith(`${EXPERIMENT_LOG_COLUMNS.join(',')}\n`));
    const second = buildExperimentLogAppend(first.text, { ...RECORD, hookText: 'second' });
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(parseCsv(second.text).length, 3);
    // No trailing newline in the existing file still appends on a new line.
    const noNewline = buildExperimentLogAppend(first.text.trimEnd(), RECORD);
    assert.equal(noNewline.ok, true);
    if (noNewline.ok) assert.equal(parseCsv(noNewline.text).length, 3);
  });

  it('refuses a file whose header does not match the format', () => {
    const built = buildExperimentLogAppend('date,project,views\n2026-12-31,X,10\n', RECORD);
    assert.equal(built.ok, false);
    if (!built.ok) assert.match(built.detail, /refusing to append/);
  });

  it('appendRenderLog is flag-gated and writes to a temp file when on', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-render-log-'));
    const file = path.join(dir, 'experiment-log.csv');
    try {
      const off = appendRenderLog(file, RECORD, { env: {} });
      assert.equal(off.status, 'disabled');
      assert.equal(fs.existsSync(file), false, 'flag off must write nothing');

      const first = appendRenderLog(file, RECORD, { env: ENABLED });
      assert.equal(first.status, 'appended');
      const second = appendRenderLog(file, { ...RECORD, hookText: 'second render' }, { env: ENABLED });
      assert.equal(second.status, 'appended');

      const table = parseCsv(fs.readFileSync(file, 'utf8'));
      assert.deepEqual(table[0], [...EXPERIMENT_LOG_COLUMNS]);
      assert.equal(table.length, 3);
      assert.equal(table[2][EXPERIMENT_LOG_COLUMNS.indexOf('hook_text')], 'second render');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
