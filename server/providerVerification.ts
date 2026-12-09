import fs from 'fs';
import path from 'path';
import type { ProviderProbeResult } from '../src/types/studio';

/**
 * Persistent provider verification memory.
 *
 * A successful live probe used to live only in an in-memory cache, so a
 * server restart reset a proven seat (e.g. Groq verified 8 Dec 2026) to
 * "Key set — not tested yet". This store keeps ONLY seat id, timestamp,
 * latency and HTTP status — never key material or masked keys.
 */
export interface ProviderVerification {
  providerId: string;
  verifiedAt: string;
  latencyMs: number | null;
  httpStatus: number | null;
  configured: boolean;
}

/** A verification older than this is shown as stale, not "working". */
export const PROVIDER_VERIFICATION_STALE_MS = 7 * 24 * 60 * 60_000;

export function providerVerificationPath(): string {
  return (
    process.env.PROOFCUT_PROVIDER_HEALTH_PATH?.trim() ||
    path.resolve(process.cwd(), 'data', 'provider-verifications.json')
  );
}

export function loadProviderVerifications(
  filePath: string = providerVerificationPath()
): Map<string, ProviderVerification> {
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
    const rows = Array.isArray(raw) ? raw : [];
    const out = new Map<string, ProviderVerification>();
    for (const row of rows as Partial<ProviderVerification>[]) {
      if (
        typeof row?.providerId === 'string' &&
        typeof row?.verifiedAt === 'string' &&
        Number.isFinite(Date.parse(row.verifiedAt))
      ) {
        out.set(row.providerId, {
          providerId: row.providerId,
          verifiedAt: row.verifiedAt,
          latencyMs: typeof row.latencyMs === 'number' ? row.latencyMs : null,
          httpStatus: typeof row.httpStatus === 'number' ? row.httpStatus : null,
          configured: row.configured !== false,
        });
      }
    }
    return out;
  } catch {
    return new Map();
  }
}

export function recordProviderVerification(
  result: Pick<ProviderProbeResult, 'id' | 'status' | 'checkedAt' | 'latencyMs' | 'httpStatus' | 'configured'>,
  filePath: string = providerVerificationPath()
): ProviderVerification | null {
  if (result.status !== 'Working') return null;
  const entry: ProviderVerification = {
    providerId: result.id,
    verifiedAt: result.checkedAt || new Date().toISOString(),
    latencyMs: typeof result.latencyMs === 'number' ? result.latencyMs : null,
    httpStatus: typeof result.httpStatus === 'number' ? result.httpStatus : null,
    configured: result.configured,
  };
  const all = loadProviderVerifications(filePath);
  all.set(entry.providerId, entry);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify([...all.values()], null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
  return entry;
}

export function isVerificationStale(verifiedAt: string, nowMs: number = Date.now()): boolean {
  const t = Date.parse(verifiedAt);
  return !Number.isFinite(t) || nowMs - t > PROVIDER_VERIFICATION_STALE_MS;
}

/**
 * Merge persisted verifications into provider rows. Fresh verification
 * (<=7 days, key still configured as at verification time) restores
 * "Working" with a last-verified label; stale verification is shown
 * honestly as last-verified + retest, never as currently working.
 */
export function applyProviderVerifications(
  providers: ProviderProbeResult[],
  verifications: Map<string, ProviderVerification> = loadProviderVerifications(),
  nowMs: number = Date.now()
): ProviderProbeResult[] {
  return providers.map((p) => {
    const v = verifications.get(p.id);
    if (!v || v.configured !== p.configured) return p;
    const stale = isVerificationStale(v.verifiedAt, nowMs);
    const dateLabel = new Date(v.verifiedAt).toISOString().slice(0, 10);
    if (stale) {
      return {
        ...p,
        status: p.status === 'Working' ? 'Not connected yet' : p.status,
        lastVerifiedAt: v.verifiedAt,
        verificationStale: true,
        latencyMs: p.latencyMs ?? v.latencyMs ?? undefined,
        detail: `${p.detail} Last verified ${dateLabel} — that check is stale, click Test to re-verify.`,
      };
    }
    return {
      ...p,
      status: 'Working',
      lastVerifiedAt: v.verifiedAt,
      verificationStale: false,
      latencyMs: p.latencyMs ?? v.latencyMs ?? undefined,
      httpStatus: p.httpStatus ?? v.httpStatus ?? undefined,
      detail: p.detail.includes('Last verified')
        ? p.detail
        : `${p.detail} Last verified ${dateLabel}.`,
    };
  });
}
