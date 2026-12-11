// Central asset-delivery authorization (PR58 trust boundaries).
// Every file-delivery route (/media, /videos, /audio) must pass
// through deliveryGate so an agency-linked file is served only while
// agencyClipExportGate passes (both approvals + authorization valid).
// Revocation therefore blocks direct URLs on every route, and
// agency-linked files are never cacheable (no stale-copy bypass).
//
// Claude Fix 1B/1C (11 Dec 2026): filename matching is normalised the
// way Windows/macOS filesystems resolve names — case-insensitively,
// ignoring trailing dots/spaces and any query string — so OUT.MP4,
// out.mp4. and out.mp4?x=1 cannot slip past a gate recorded for
// out.mp4. A missing/unreadable workspace fails CLOSED: if we cannot
// prove a file is unlinked personal media, we do not serve it.
import fs from 'node:fs';
import path from 'node:path';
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
  /** Suggested HTTP status when ok is false (409 gate, 503 unreadable). */
  status?: number;
  cacheControl: string;
}

/**
 * Normalise a delivery filename (or the tail of a stored URL) for
 * comparison: drop query/hash, take the last path segment, strip
 * trailing dots/spaces (Windows), lowercase (Windows/macOS default).
 */
export function normalizeDeliveryFilename(name: string): string {
  if (!name) return '';
  let s = String(name).split(/[?#]/)[0];
  try { s = decodeURIComponent(s); } catch { /* keep raw */ }
  s = s.split(/[\\/]/).pop() ?? '';
  return s.replace(/[. ]+$/, '').toLowerCase();
}

/**
 * Resolve a requested filename inside dir, tolerating the same
 * case/trailing-dot variants the gate normalises, so an approved
 * file serves identically on Linux and Windows. Returns the real
 * on-disk path or null. Never escapes dir.
 */
export function resolveDeliveryFile(dir: string, filename: string): string | null {
  const exact = path.resolve(dir, filename);
  if (!exact.startsWith(dir + path.sep)) return null;
  if (fs.existsSync(exact) && fs.statSync(exact).isFile()) return exact;
  const wanted = normalizeDeliveryFilename(filename);
  if (!wanted) return null;
  let entries: string[];
  try { entries = fs.readdirSync(dir); } catch { return null; }
  const hit = entries.find((e) => normalizeDeliveryFilename(e) === wanted);
  if (!hit) return null;
  const resolved = path.resolve(dir, hit);
  return resolved.startsWith(dir + path.sep) ? resolved : null;
}

/** Find the agency clip (if any) whose linked reel references filename. */
export function findLinkedAgencyClip(ws: DeliveryWorkspace | null | undefined, filename: string): any | null {
  if (!ws || !filename) return null;
  const wanted = normalizeDeliveryFilename(filename);
  if (!wanted) return null;
  return (ws.agencyClipDrafts ?? []).find((c: any) => {
    const reel = (ws.uploadReels ?? []).find((r: any) => r.id === c.uploadReelId);
    const refs: unknown[] = [
      reel?.clip?.mediaUrl,
      reel?.clip?.outputFilename,
      reel?.clip?.audioUrl,
      c.outputFilename,
      c.audioUrl,
      c.mediaUrl,
    ];
    return refs.some((u) => typeof u === 'string' && normalizeDeliveryFilename(u) === wanted);
  }) ?? null;
}

/** Persisted export manifest for this filename, if any (PR59). */
export function findExportManifest(ws: DeliveryWorkspace | null | undefined, filename: string): ExportManifest | null {
  const wanted = normalizeDeliveryFilename(filename);
  for (const run of ws?.reelRuns ?? []) {
    const m = run?.lastExport?.manifest;
    if (m && typeof m.outputFilename === 'string' && normalizeDeliveryFilename(m.outputFilename) === wanted) {
      return m as ExportManifest;
    }
  }
  return null;
}

export function deliveryGate(
  ws: DeliveryWorkspace | null | undefined,
  filename: string,
  now: Date = new Date(),
  opts: { fileSha256?: string } = {},
): DeliveryVerdict {
  // Fail closed: no readable workspace = cannot prove the file is
  // unlinked personal media (Claude Fix 1C; previously fail-open).
  if (!ws) {
    return {
      ok: false, agencyLinked: true, status: 503, code: 'WORKSPACE_UNREADABLE',
      error: 'Workspace could not be read, so delivery authorization cannot be verified. File not served.',
      cacheControl: 'no-store',
    };
  }
  // PR59 delivery recheck: a sealed manifest is authoritative at
  // delivery time too — identity drift, tampered manifest, or file
  // bytes that differ from the sealed SHA-256 block agency delivery.
  const manifest = findExportManifest(ws, filename);
  if (manifest) {
    const entries = buildAssetRegistry((ws.materials ?? []) as any).entries as any;
    const verdict = manifestGate(manifest, entries, { fileSha256: opts.fileSha256 });
    if (!verdict.ok) {
      return { ok: false, agencyLinked: true, status: 409, error: verdict.blockedReasons.join(' '), code: 'MANIFEST_GATE_BLOCKED', cacheControl: 'no-store' };
    }
  }
  const linkedClip = findLinkedAgencyClip(ws, filename);
  if (!linkedClip) {
    return { ok: true, agencyLinked: !!manifest, cacheControl: manifest ? 'no-store' : 'private, max-age=3600' };
  }
  const client = (ws.agencyClients ?? []).find((c: any) => c.id === linkedClip.clientId) ?? null;
  const gate = agencyClipExportGate(linkedClip, client, now);
  if (!gate.ok) {
    return { ok: false, agencyLinked: true, status: 409, error: gate.error, code: 'EXPORT_GATE_BLOCKED', cacheControl: 'no-store' };
  }
  // Approved agency files: re-check on every delivery, never cached,
  // so a later revocation takes effect immediately.
  return { ok: true, agencyLinked: true, cacheControl: 'no-store' };
}
