/**
 * Phase 4 (d) — licence register gate.
 *
 * Rule from the plan: every sourced clip, image, meme, music track
 * and font gets a register row with source URL and licence proof.
 * "No row and no proof = do not publish." This module parses the
 * licence-register.csv format and checks an asset list against it:
 * a missing row, missing proof URL, or a source-URL mismatch blocks
 * (or warns, in warn mode) by asset name. It never clears an asset
 * on vibes — EXAMPLE rows are ignored so the template row can never
 * accidentally clear a real asset.
 *
 * Flag-gated: with the flag off the gate reports `disabled` and
 * makes no publish decision either way; the human approval gate and
 * auto-publish-off rule are unchanged.
 */
import {
  disabledStatus,
  isAdapterEnabled,
} from './adapterFlags';
import { parseCsv } from './csv';

/** Exact header of licence-register.csv. */
export const LICENCE_REGISTER_COLUMNS = [
  'date',
  'project',
  'asset_type',
  'asset_name',
  'source',
  'source_url',
  'licence',
  'licence_proof_url',
  'commercial_use',
  'client_use',
  'ai_training_allowed',
  'attribution_required',
  'used_in',
  'notes',
] as const;

export type LicenceRegisterColumn = (typeof LICENCE_REGISTER_COLUMNS)[number];

export type LicenceRegisterRow = Record<LicenceRegisterColumn, string>;

export interface ParsedLicenceRegister {
  rows: LicenceRegisterRow[];
  /** Header problems, e.g. a missing column. Empty when clean. */
  errors: string[];
}

/**
 * Parse register CSV text. Columns are matched by header name, so a
 * reordered sheet still parses; a missing required column is an
 * error and yields no rows (the gate then blocks, honestly).
 */
export function parseLicenceRegister(csvText: string): ParsedLicenceRegister {
  const table = parseCsv(csvText);
  if (table.length === 0) {
    return { rows: [], errors: ['licence register is empty'] };
  }
  const header = table[0].map((cell) => cell.trim().toLowerCase());
  const indexByColumn = new Map<string, number>();
  const errors: string[] = [];
  for (const column of LICENCE_REGISTER_COLUMNS) {
    const index = header.indexOf(column);
    if (index < 0) errors.push(`licence register is missing column "${column}"`);
    else indexByColumn.set(column, index);
  }
  if (errors.length > 0) return { rows: [], errors };

  const rows: LicenceRegisterRow[] = [];
  for (const cells of table.slice(1)) {
    const row = {} as LicenceRegisterRow;
    for (const column of LICENCE_REGISTER_COLUMNS) {
      row[column] = (cells[indexByColumn.get(column) ?? -1] ?? '').trim();
    }
    if (row.asset_name === '' && row.source_url === '') continue;
    rows.push(row);
  }
  return { rows, errors: [] };
}

export interface AssetToCheck {
  assetName: string;
  /** When known, must match the register row's source_url. */
  sourceUrl?: string;
  assetType?: string;
}

export type AssetLicenceStatus =
  | 'ok'
  | 'missing-row'
  | 'missing-proof'
  | 'missing-source-url'
  | 'source-url-mismatch';

export interface AssetLicenceResult {
  assetName: string;
  status: AssetLicenceStatus;
  detail: string;
}

export interface LicenceGateResult {
  /** allow = every asset ok; warn/block per mode when any asset is not. */
  decision: 'allow' | 'warn' | 'block' | 'disabled';
  mode: 'block' | 'warn';
  results: AssetLicenceResult[];
  detail: string;
}

const normalizeName = (value: string): string => value.trim().toLowerCase();
const normalizeUrl = (value: string): string => value.trim().replace(/\/+$/, '').toLowerCase();

function checkOneAsset(
  asset: AssetToCheck,
  rows: LicenceRegisterRow[],
): AssetLicenceResult {
  const name = asset.assetName;
  // EXAMPLE template rows never clear a real asset.
  const realRows = rows.filter((row) => normalizeName(row.project) !== 'example');
  const row = realRows.find(
    (candidate) => normalizeName(candidate.asset_name) === normalizeName(name),
  );
  if (!row) {
    return {
      assetName: name,
      status: 'missing-row',
      detail: `No licence register row for "${name}" — no row and no proof means do not publish.`,
    };
  }
  if (row.licence_proof_url === '') {
    return {
      assetName: name,
      status: 'missing-proof',
      detail: `Register row for "${name}" has no licence_proof_url — add proof before publishing.`,
    };
  }
  if (row.source_url === '') {
    return {
      assetName: name,
      status: 'missing-source-url',
      detail: `Register row for "${name}" has no source_url — record where it came from.`,
    };
  }
  if (
    asset.sourceUrl &&
    normalizeUrl(asset.sourceUrl) !== normalizeUrl(row.source_url)
  ) {
    return {
      assetName: name,
      status: 'source-url-mismatch',
      detail: `Source URL for "${name}" does not match the register row — check which asset was actually used.`,
    };
  }
  return {
    assetName: name,
    status: 'ok',
    detail: `"${name}" has a register row with licence proof (${row.licence || 'licence recorded'}).`,
  };
}

/**
 * Check assets against register rows. Pure: flag handling lives in
 * runLicenceGate. In block mode any non-ok asset blocks; in warn
 * mode it warns and lets the human decide, with reasons attached.
 */
export function checkAssetsAgainstRegister(
  assets: AssetToCheck[],
  rows: LicenceRegisterRow[],
  mode: 'block' | 'warn' = 'block',
): LicenceGateResult {
  const results = assets.map((asset) => checkOneAsset(asset, rows));
  const problems = results.filter((result) => result.status !== 'ok');
  if (problems.length === 0) {
    return {
      decision: 'allow',
      mode,
      results,
      detail: `All ${results.length} asset(s) have licence rows with proof. Human approval still required.`,
    };
  }
  return {
    decision: mode,
    mode,
    results,
    detail:
      `${problems.length} of ${results.length} asset(s) failed the licence gate: ` +
      problems.map((problem) => `${problem.assetName} (${problem.status})`).join(', ') +
      '. No row and no proof means do not publish.',
  };
}

/**
 * Flag-gated entry point: parse the register text and check assets.
 * Flag off = `disabled`, no decision. A register that fails to parse
 * blocks in block mode (an unreadable register proves nothing).
 */
export function runLicenceGate(
  assets: AssetToCheck[],
  registerCsvText: string,
  options: {
    env?: Record<string, string | undefined>;
    mode?: 'block' | 'warn';
  } = {},
): LicenceGateResult {
  const env = options.env ?? process.env;
  const mode = options.mode ?? 'block';
  if (!isAdapterEnabled('licenceGate', env)) {
    return {
      decision: 'disabled',
      mode,
      results: [],
      detail: disabledStatus('licenceGate').detail,
    };
  }
  const parsed = parseLicenceRegister(registerCsvText);
  if (parsed.errors.length > 0) {
    return {
      decision: mode,
      mode,
      results: assets.map((asset) => ({
        assetName: asset.assetName,
        status: 'missing-row' as const,
        detail: `Licence register could not be read: ${parsed.errors.join('; ')}`,
      })),
      detail: `Licence register unreadable (${parsed.errors.join('; ')}) — nothing is cleared.`,
    };
  }
  return checkAssetsAgainstRegister(assets, parsed.rows, mode);
}
