/**
 * Phase 4 (e) — per-render logging to the experiment log.
 *
 * Appends one row in experiment-log.csv format per render: hook
 * type, format, caption mode, music source, QA result, score and
 * (later) retention numbers. This feeds the Stage 14 experiment
 * sheet so format decisions come from evidence, not memory.
 *
 * Flag-gated and conservative: flag off writes nothing; a missing
 * or empty file gets the exact header first; an existing file with
 * a different header is refused rather than corrupted. Unknown
 * fields stay empty — a metric is never invented at render time.
 */
import fs from 'fs';
import {
  disabledStatus,
  isAdapterEnabled,
} from './adapterFlags';
import { formatCsvRow, parseCsv } from './csv';

/** Exact header of experiment-log.csv. */
export const EXPERIMENT_LOG_COLUMNS = [
  'date',
  'project',
  'platform',
  'format',
  'hook_type',
  'hook_text',
  'script_source',
  'caption_mode',
  'music_source',
  'tools_used',
  'qa_pass',
  'score_out_of_10',
  'views',
  'watch_time',
  'retention_3s',
  'retention_end',
  'shares',
  'saves',
  'comments',
  'follows',
  'notes',
  'next_change',
] as const;

export type ExperimentLogColumn = (typeof EXPERIMENT_LOG_COLUMNS)[number];

/** What a render knows about itself; everything is optional. */
export interface RenderRecord {
  /** ISO date (YYYY-MM-DD). Defaults to today (UTC) when omitted. */
  date?: string;
  project?: string;
  platform?: string;
  format?: string;
  hookType?: string;
  hookText?: string;
  scriptSource?: string;
  captionMode?: string;
  musicSource?: string;
  toolsUsed?: string[];
  /** QA gate outcome; omit when QA did not run (stays empty). */
  qaPass?: boolean;
  scoreOutOf10?: number;
  views?: number;
  watchTime?: string;
  retention3s?: string;
  retentionEnd?: string;
  shares?: number;
  saves?: number;
  comments?: number;
  follows?: number;
  notes?: string;
  nextChange?: string;
}

const num = (value: number | undefined): string =>
  typeof value === 'number' && Number.isFinite(value) ? String(value) : '';

/** Map a render record to experiment-log column values, in order. */
export function renderRecordToRow(record: RenderRecord): string[] {
  const values: Record<ExperimentLogColumn, string> = {
    date: record.date ?? new Date().toISOString().slice(0, 10),
    project: record.project ?? '',
    platform: record.platform ?? '',
    format: record.format ?? '',
    hook_type: record.hookType ?? '',
    hook_text: record.hookText ?? '',
    script_source: record.scriptSource ?? '',
    caption_mode: record.captionMode ?? '',
    music_source: record.musicSource ?? '',
    tools_used: (record.toolsUsed ?? []).join('; '),
    qa_pass: record.qaPass === undefined ? '' : record.qaPass ? 'yes' : 'no',
    score_out_of_10: num(record.scoreOutOf10),
    views: num(record.views),
    watch_time: record.watchTime ?? '',
    retention_3s: record.retention3s ?? '',
    retention_end: record.retentionEnd ?? '',
    shares: num(record.shares),
    saves: num(record.saves),
    comments: num(record.comments),
    follows: num(record.follows),
    notes: record.notes ?? '',
    next_change: record.nextChange ?? '',
  };
  return EXPERIMENT_LOG_COLUMNS.map((column) => values[column]);
}

/** One CSV line for a render record (no trailing newline). */
export function formatExperimentLogRow(record: RenderRecord): string {
  return formatCsvRow(renderRecordToRow(record));
}

export type AppendResult =
  | { status: 'disabled'; detail: string }
  | { status: 'error'; detail: string }
  | { status: 'appended'; detail: string; row: string };

/**
 * Pure core: given the existing file text ('' when absent/empty),
 * produce the new text with the render row appended, or an error
 * when the existing header does not match the experiment-log format.
 */
export function buildExperimentLogAppend(
  existingText: string,
  record: RenderRecord,
): { ok: true; text: string; row: string } | { ok: false; detail: string } {
  const row = formatExperimentLogRow(record);
  if (existingText.trim() === '') {
    return { ok: true, text: `${EXPERIMENT_LOG_COLUMNS.join(',')}\n${row}\n`, row };
  }
  const table = parseCsv(existingText);
  const header = (table[0] ?? []).map((cell) => cell.trim());
  const matches =
    header.length === EXPERIMENT_LOG_COLUMNS.length &&
    EXPERIMENT_LOG_COLUMNS.every((column, index) => header[index] === column);
  if (!matches) {
    return {
      ok: false,
      detail:
        'Existing experiment log header does not match the expected format — refusing to append and corrupt it.',
    };
  }
  const separator = existingText.endsWith('\n') ? '' : '\n';
  return { ok: true, text: `${existingText}${separator}${row}\n`, row };
}

export interface RenderLogFs {
  existsSync: (path: string) => boolean;
  readFileSync: (path: string, encoding: 'utf8') => string;
  writeFileSync: (path: string, data: string, encoding: 'utf8') => void;
  appendFileSync: (path: string, data: string, encoding: 'utf8') => void;
}

/**
 * Flag-gated append to an experiment-log file. Creates the file
 * with the exact header when absent. Injectable fs for tests; the
 * default is node:fs. Synchronous and small by design — one row
 * per render, never a hot path.
 */
export function appendRenderLog(
  filePath: string,
  record: RenderRecord,
  options: {
    env?: Record<string, string | undefined>;
    fsImpl?: RenderLogFs;
  } = {},
): AppendResult {
  const env = options.env ?? process.env;
  if (!isAdapterEnabled('renderLog', env)) {
    return { status: 'disabled', detail: disabledStatus('renderLog').detail };
  }
  if (typeof filePath !== 'string' || filePath.trim() === '') {
    return { status: 'error', detail: 'Experiment log path is empty — nothing written.' };
  }
  const fsImpl: RenderLogFs = options.fsImpl ?? fs;
  try {
    const existing = fsImpl.existsSync(filePath)
      ? fsImpl.readFileSync(filePath, 'utf8')
      : '';
    const built = buildExperimentLogAppend(existing, record);
    if (!built.ok) return { status: 'error', detail: built.detail };
    if (existing.trim() === '') {
      fsImpl.writeFileSync(filePath, built.text, 'utf8');
    } else {
      // Append only the new bytes so a concurrent reader never sees
      // a truncated log.
      fsImpl.appendFileSync(filePath, built.text.slice(existing.length), 'utf8');
    }
    return { status: 'appended', detail: `Render logged to ${filePath}`, row: built.row };
  } catch (err) {
    return {
      status: 'error',
      detail: `Could not write experiment log: ${err instanceof Error ? err.message : 'unknown error'}`,
    };
  }
}
