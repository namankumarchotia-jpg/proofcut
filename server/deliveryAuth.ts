// Central asset-delivery authorization (PR58 trust boundaries).
// Every file-delivery route (/media, /videos, /audio) must pass
// through deliveryGate so an agency-linked file is served only while
// agencyClipExportGate passes (both approvals + authorization valid).
// Revocation therefore blocks direct URLs on every route, and
// agency-linked files are never cacheable (no stale-copy bypass).
import { agencyClipExportGate } from '../src/lib/agencyClients';
import { manifestGate, type ExportManifest } from './exportManifest';
import { buildAssetRegistry } from '../src/lib/assetRegistry';

export interface DeliveryWorkspace {
  agencyClipDrafts?: any[];
  uploadReels?: any[];
  agencyClients?: any[];
  materials?: any[];
  reelRuns?: any[];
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

/** Persisted export manifest for this filename, if any (PR59). */
export function findExportManifest(ws: DeliveryWorkspace | null | undefined, filename: string): ExportManifest | null {
  for (const run of ws?.reelRuns ?? []) {
    const m = run?.lastExport?.manifest;
    if (m && m.outputFilename === filename) return m as ExportManifest;
  }
  return null;
}

export function deliveryGate(
  ws: DeliveryWorkspace | null | undefined,
  filename: string,
  now: Date = new Date(),
  opts: { fileSha256?: string } = {},
): DeliveryVerdict {
  // PR59 delivery recheck: a sealed manifest is authoritative at
  // delivery time too — identity drift, tampered manifest, or file
  // bytes that differ from the sealed SHA-256 block agency delivery.
  const manifest = findExportManifest(ws, filename);
  if (manifest) {
    const entries = buildAssetRegistry((ws?.materials ?? []) as any).entries as any;
    const verdict = manifestGate(manifest, entries, { fileSha256: opts.fileSha256 });
    if (!verdict.ok) {
      return { ok: false, agencyLinked: true, error: verdict.blockedReasons.join(' '), code: 'MANIFEST_GATE_BLOCKED', cacheControl: 'no-store' };
    }
  }
  const linkedClip = findLinkedAgencyClip(ws, filename);
  if (!linkedClip) {
    return { ok: true, agencyLinked: !!manifest, cacheControl: manifest ? 'no-store' : 'private, max-age=3600' };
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
