/**
 * Agency audit-log CSV export endpoint handler (review-fix round).
 *
 * Wiring (server.ts, one route — left to the parent/monolith merge
 * because server.ts is being split in parallel):
 *   app.get('/api/creators/:id/agency/audit.csv', (req, res) => {
 *     const ws = loadCreatorWorkspace(req.params.id);
 *     if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
 *     sendAgencyAuditCsv(res, ws);
 *   });
 * Until that lands, the Agency Clients UI downloads the identical CSV
 * client-side from the workspace audit log (auditLogToCsv), so the
 * export is usable either way.
 *
 * The audit export is intentionally not blocked by authorization
 * revocation/expiry: the trail is the evidence of what happened
 * under the authorization while it stood. Clip export is gated
 * separately (agencyClipExportGate).
 */
import { auditCsvFilename, auditLogToCsv } from '../src/lib/agencyClients';
import type { CreatorWorkspace } from '../src/types/studio';

export interface CsvResponse {
  status: (code: number) => CsvResponse;
  setHeader: (name: string, value: string) => void;
  send: (body: string) => unknown;
}

export function agencyAuditCsv(
  workspace: Pick<CreatorWorkspace, 'id' | 'auditLog'>,
  nowIso: string = new Date().toISOString()
): { filename: string; csv: string; eventCount: number } {
  const events = workspace.auditLog ?? [];
  return {
    filename: auditCsvFilename(workspace.id, nowIso),
    csv: auditLogToCsv(events),
    eventCount: events.length,
  };
}

export function sendAgencyAuditCsv(
  res: CsvResponse,
  workspace: Pick<CreatorWorkspace, 'id' | 'auditLog'>,
  nowIso: string = new Date().toISOString()
): void {
  const { filename, csv } = agencyAuditCsv(workspace, nowIso);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
}
