// Central asset-delivery authorization (PR58 trust boundaries).
// Every file-delivery route (/media, /videos, /audio) must pass
// through deliveryGate so an agency-linked file is served only while
// agencyClipExportGate passes (both approvals + authorization valid).
// Revocation therefore blocks direct URLs on every route, and
// agency-linked files are never cacheable (no stale-copy bypass).
import { agencyClipExportGate } from '../src/lib/agencyClients';

export interface DeliveryWorkspace {
  agencyClipDrafts?: any[];
  uploadReels?: any[];
  agencyClients?: any[];
}

export interface DeliveryVerdict {
  ok: boolean;
  agencyLinked: boolean;
  error?: string;
  code?: string;
  cacheControl: string;
}

/** Find the agency clip (if any) whose linked reel references filename. */
export function findLinkedAgencyClip(ws: DeliveryWorkspace | null | undefined, filename: string): any | null {
  if (!ws || !filename) return null;
  return (ws.agencyClipDrafts ?? []).find((c: any) => {
    const reel = (ws.uploadReels ?? []).find((r: any) => r.id === c.uploadReelId);
    const urls: unknown[] = [
      reel?.clip?.mediaUrl,
      reel?.clip?.outputFilename ? '/media/' + reel.clip.outputFilename : undefined,
      reel?.clip?.outputFilename ? '/videos/' + reel.clip.outputFilename : undefined,
      reel?.clip?.audioUrl,
      c.outputFilename ? '/media/' + c.outputFilename : undefined,
      c.outputFilename ? '/videos/' + c.outputFilename : undefined,
    ];
    return urls.some((u) => typeof u === 'string' && u.endsWith('/' + filename));
  }) ?? null;
}

export function deliveryGate(ws: DeliveryWorkspace | null | undefined, filename: string, now: Date = new Date()): DeliveryVerdict {
  const linkedClip = findLinkedAgencyClip(ws, filename);
  if (!linkedClip) {
    return { ok: true, agencyLinked: false, cacheControl: 'private, max-age=3600' };
  }
  const client = (ws?.agencyClients ?? []).find((c: any) => c.id === linkedClip.clientId) ?? null;
  const gate = agencyClipExportGate(linkedClip, client, now);
  if (!gate.ok) {
    return { ok: false, agencyLinked: true, error: gate.error, code: 'EXPORT_GATE_BLOCKED', cacheControl: 'no-store' };
  }
  // Approved agency files: re-check on every delivery, never cached,
  // so a later revocation takes effect immediately.
  return { ok: true, agencyLinked: true, cacheControl: 'no-store' };
}
