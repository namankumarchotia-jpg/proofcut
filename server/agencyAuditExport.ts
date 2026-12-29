/**
 * Agency audit-log CSV export endpoint handler (review-fix round).
 *
 * Wiring (server.ts): GET /api/creators/:id/agency/audit.csv loads
 * the workspace and calls sendAgencyAuditCsv. The Agency Clients UI
 * downloads the identical CSV client-side (auditLogToCsvDetailed).
 *
 * The audit export is intentionally not blocked by authorization
 * revocation/expiry: the trail is the evidence of what happened
 * under the authorization while it stood. Clip export is gated
 * separately (agencyClipExportGate).
 *
 * Batch 40 (batch39 hunt #6): export NEVER throws on a corrupt
 * workspace/log/row. Corruption degrades disclosed — degraded rows
 * and 'unknown' costs in the CSV, `degraded`/`warnings` in the
 * result, and an X-ProofCut-Audit-Degraded header on the response —
 * instead of a 500 or NaN/Infinity/formula cells shipped verbatim.
 *
 * Batch 77 (batch76 hunt #5): the server export is bounded and
 * clock-honest — at most MAX_AUDIT_EXPORT_ROWS rows and bounded
 * field lengths are exported (omissions/truncation disclosed as
 * degraded, so 100k rows no longer ship a multi-megabyte CSV
 * reading clean), future-dated rows and a future export clock
 * degrade disclosed (filename falls back to undated instead of
 * stamping year 2999), and getter/corrupt rows fail closed to
 * degraded rows instead of throwing. Sensitive-cell screening
 * (Unicode-digit phones, leet guarantees) lives in agencyClients
 * csvCell/agencyTextUnsafe and applies to every exported cell.
 */
import { auditCsvFilename, auditLogToCsvDetailed } from '../src/lib/agencyClients';
import type { CreatorWorkspace } from '../src/types/studio';

export interface CsvResponse {
  status: (code: number) => CsvResponse;
  setHeader: (name: string, value: string) => void;
  send: (body: string) => unknown;
}

export interface AgencyAuditCsvResult {
  filename: string;
  csv: string;
  eventCount: number;
  degraded: boolean;
  warnings: string[];
}

/** Hard row cap for one server export; omissions are disclosed. */
export const MAX_AUDIT_EXPORT_ROWS = 1_000;
const FUTURE_SKEW_MS = 5 * 60_000;
const FIELD_CAPS: Record<string, number> = {
  timestamp: 64,
  stage: 120,
  action: 300,
  why: 1_000,
  evidence: 1_000,
  model: 120,
  prevHash: 128,
  hash: 128,
};
const TEXT_FIELDS = Object.keys(FIELD_CAPS);

const FALLBACK_CSV =
  'timestamp,stage,action,why,evidence,model,cost_usd,cost_inr,prev_hash,hash\r\n' +
  ',CORRUPT_AUDIT_RECORD,Audit export degraded,' +
  'Export degraded: audit log could not be read; no events could be exported.,,,unknown,unknown,,\r\n';

export function agencyAuditCsv(
  workspace: Pick<CreatorWorkspace, 'id' | 'auditLog'>,
  nowIso: string = new Date().toISOString()
): AgencyAuditCsvResult {
  const warnings: string[] = [];
  try {
    let id: unknown;
    let auditLog: unknown;
    try {
      if (!workspace || typeof workspace !== 'object' || Array.isArray(workspace)) {
        warnings.push('Export degraded: workspace record was corrupt; no audit events could be exported.');
      } else {
        id = workspace.id;
        auditLog = workspace.auditLog;
        if (typeof id !== 'string' || !id.trim()) {
          warnings.push('Export degraded: workspace id was corrupt; filename uses a safe fallback.');
        }
        if (auditLog === undefined || auditLog === null) {
          // A workspace with no log yet is empty, not corrupt.
          auditLog = [];
        }
      }
    } catch {
      warnings.push('Export degraded: workspace record could not be read; no audit events could be exported.');
      id = undefined;
      auditLog = undefined;
    }

    // Export clock: corrupt or future-dated clocks degrade and the
    // filename is undated — never a year-2999 stamp reading clean.
    let safeNow = 'undated';
    const nowMs = typeof nowIso === 'string' ? Date.parse(nowIso) : NaN;
    if (Number.isFinite(nowMs) && nowMs <= Date.now() + FUTURE_SKEW_MS) {
      safeNow = nowIso;
    } else if (nowIso !== undefined) {
      warnings.push(Number.isFinite(nowMs)
        ? 'Export degraded: export clock was future-dated; filename is undated.'
        : 'Export degraded: export clock was corrupt; filename is undated.');
    }

    // Bound rows/fields and screen row clocks before the shared
    // CSV builder runs. Getter rows become corrupt placeholders.
    let exportLog: unknown = auditLog;
    let omittedRows = 0;
    let isArray = false;
    try {
      isArray = Array.isArray(auditLog);
    } catch {
      isArray = false;
    }
    if (isArray) {
      const rows = auditLog as unknown[];
      let total = 0;
      try {
        total = rows.length;
      } catch {
        total = 0;
        warnings.push('Export degraded: audit log could not be read; no audit events could be exported.');
        exportLog = undefined;
      }
      if (exportLog !== undefined) {
        omittedRows = Math.max(0, total - MAX_AUDIT_EXPORT_ROWS);
        if (omittedRows > 0) {
          warnings.push(
            `Export degraded: ${omittedRows} audit row(s) omitted past the ${MAX_AUDIT_EXPORT_ROWS}-row export cap.`,
          );
        }
        let sliced: unknown[] = [];
        try {
          sliced = rows.slice(0, MAX_AUDIT_EXPORT_ROWS);
        } catch {
          warnings.push('Export degraded: audit log could not be read; no audit events could be exported.');
          sliced = [];
        }
        let truncatedField = false;
        let futureRow = false;
        let unreadableRow = false;
        exportLog = sliced.map((row) => {
          try {
            if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
            const src = row as Record<string, unknown>;
            const clone: Record<string, unknown> = {
              costUsd: src.costUsd,
              costInr: src.costInr,
            };
            for (const field of TEXT_FIELDS) {
              const value = src[field];
              if (typeof value === 'string') {
                const cap = FIELD_CAPS[field];
                if (value.length > cap) {
                  clone[field] = value.slice(0, cap);
                  truncatedField = true;
                } else {
                  clone[field] = value;
                }
              } else if (value === undefined || value === null
                || typeof value === 'number' || typeof value === 'boolean') {
                clone[field] = value;
              } else {
                // BigInt/symbol/function/object text is corrupt;
                // an object placeholder makes csvCell disclose it.
                clone[field] = {};
              }
            }
            const ts = clone.timestamp;
            if (typeof ts === 'string') {
              const tsMs = Date.parse(ts);
              if (Number.isFinite(tsMs) && tsMs > Date.now() + FUTURE_SKEW_MS) {
                futureRow = true;
              }
            }
            return clone;
          } catch {
            unreadableRow = true;
            return null;
          }
        });
        if (truncatedField) {
          warnings.push('Export degraded: oversize audit field(s) truncated to the export field caps.');
        }
        if (futureRow) {
          warnings.push('Export degraded: audit row(s) carry future-dated timestamps; treat their timing as unproven.');
        }
        if (unreadableRow) {
          warnings.push('Export degraded: unreadable audit row(s) exported as degraded rows.');
        }
      }
    }

    let detailed: ReturnType<typeof auditLogToCsvDetailed>;
    try {
      detailed = auditLogToCsvDetailed(exportLog);
    } catch {
      const why = 'Export degraded: audit log could not be read; no audit events could be exported.';
      return {
        filename: 'proofcut-audit-workspace-undated.csv',
        csv: FALLBACK_CSV,
        eventCount: 0,
        degraded: true,
        warnings: [...new Set([...warnings, why])],
      };
    }
    let filename: string;
    try {
      filename = auditCsvFilename(typeof id === 'string' ? id : '', safeNow);
    } catch {
      filename = 'proofcut-audit-workspace-undated.csv';
      warnings.push('Export degraded: filename could not be built; safe fallback used.');
    }
    const allWarnings = [...new Set([...warnings, ...detailed.warnings])];
    // The CSV itself discloses truncation, not just the warnings.
    const csv = omittedRows > 0
      ? detailed.csv +
        `,CORRUPT_AUDIT_RECORD,Audit export truncated,` +
        `Export degraded: ${omittedRows} further audit row(s) omitted past the ${MAX_AUDIT_EXPORT_ROWS}-row export cap.,,,unknown,unknown,,\r\n`
      : detailed.csv;
    return {
      filename,
      csv,
      eventCount: detailed.eventCount,
      degraded: detailed.degraded || warnings.length > 0,
      warnings: allWarnings,
    };
  } catch {
    const why = 'Export degraded: audit log could not be read; no audit events could be exported.';
    return {
      filename: 'proofcut-audit-workspace-undated.csv',
      csv: FALLBACK_CSV,
      eventCount: 0,
      degraded: true,
      warnings: [...new Set([...warnings, why])],
    };
  }
}

export function sendAgencyAuditCsv(
  res: CsvResponse,
  workspace: Pick<CreatorWorkspace, 'id' | 'auditLog'>,
  nowIso: string = new Date().toISOString()
): void {
  const { filename, csv, degraded } = agencyAuditCsv(workspace, nowIso);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  if (degraded) res.setHeader('X-ProofCut-Audit-Degraded', 'true');
  res.status(200).send(csv);
}
