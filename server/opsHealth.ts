import { createHash, randomUUID } from 'crypto';
import type { AuditEvent } from '../src/types/studio';

/**
 * Ops health + audit-chain verification.
 *
 * Batch 37 owner fix: an empty or all-unhashed audit chain is
 * UNMEASURED, not verified (verifyAuditChain([]) used to return
 * ok:true checked:0); NaN/Infinity costs no longer hash identically
 * to null; healthPayload never throws on an invalid Date and never
 * emits Infinity/NaN counts as evidence.
 */
export function sanitizeRequestId(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  return /^[A-Za-z0-9._-]{8,80}$/.test(s) ? s : randomUUID();
}

export function staticCacheControl(filePath: string): string {
  const p = typeof filePath === 'string' ? filePath.replace(/\\/g, '/') : '';
  if (/(^|\/)index\.html$/i.test(p)) return 'no-cache';
  if (/\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(js|css|woff2?|png|jpe?g|svg|webp)$/i.test(p)) {
    return 'public, max-age=31536000, immutable';
  }
  if (/\.(js|css|woff2?|png|jpe?g|svg|webp|ico)$/i.test(p)) return 'public, max-age=3600';
  return 'no-cache';
}


// Batch 78 (batch77 hunt #2): screened text for health/audit
// surfaces — guarantee/clearance prose, emails and phone-shaped
// digit runs (any script, or spelled) never echo or verify.
const DIGIT_BASES78 = [0x660,0x6f0,0x7c0,0x966,0x9e6,0xa66,0xae6,0xb66,0xbe6,0xc66,0xce6,0xd66,0xde6,0xe50,0xed0,0xf20,0x1040,0x1090,0x17e0,0x1810,0x1946,0x19d0,0x1a80,0x1a90,0x1b50,0x1bb0,0x1c40,0x1c50,0xa620,0xa8d0,0xa900,0xa9d0,0xa9f0,0xaa50,0xabf0,0xff10];
const foldDigits78 = (t: string): string => t.normalize('NFKC').replace(/./gu, (ch) => {
  const cp = ch.codePointAt(0) ?? 0;
  for (const b of DIGIT_BASES78) if (cp >= b && cp <= b + 9) return String(cp - b);
  return ch;
});
const SPELLED78 = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const unsafeText78 = (t: unknown, max: number): boolean => {
  if (typeof t !== 'string' || t.length > max) return true;
  const folded = foldDigits78(t);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((r) => r.replace(/\D/g, '').length >= 9)
    || SPELLED78.test(t)
    || /\bguarantee[ds]?\b|guar[a4]nteed/i.test(t)
    || /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i.test(t)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(t);
};
const safeBrokenId78 = (id: unknown): string | undefined =>
  typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(id)
    && id.replace(/\D/g, '').length < 9 ? id : undefined;

const isFiniteNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

/** Tag a value so NaN / Infinity / -Infinity / null / undefined /
 * "1" / 1 can never collide in the canonical hash input. */
const tagged = (v: unknown): unknown => {
  if (typeof v === 'number') {
    if (Number.isNaN(v)) return ['number', 'NaN'];
    if (v === Infinity) return ['number', 'Infinity'];
    if (v === -Infinity) return ['number', '-Infinity'];
    return ['number', v];
  }
  if (v === null) return ['null'];
  if (v === undefined) return ['undefined'];
  return [typeof v, String(v)];
};

export function auditEventHash(event: Omit<AuditEvent, 'hash'>): string {
  let fields: unknown[];
  try {
    const e = (event ?? {}) as Record<string, unknown>;
    fields = [
      e.id, e.timestamp, e.stage, e.action, e.why, e.evidence,
      e.model ?? '', e.costUsd, e.costInr, e.prevHash ?? '',
    ];
  } catch {
    // Throwing getter: hash a fixed corrupt marker, never throw.
    return createHash('sha256').update('audit-event-corrupt-getter').digest('hex');
  }
  // Legacy canonical form is preserved byte-for-byte for well-formed
  // events (string fields + finite costs) so existing stored chains
  // still verify. Any corrupt field switches to the tagged form,
  // where NaN/Infinity/null are distinct values.
  const wellFormed =
    fields.every((f, i) => (i === 7 || i === 8 ? isFiniteNumber(f) : typeof f === 'string'));
  const canonical = wellFormed
    ? JSON.stringify(fields)
    : JSON.stringify(['audit-event-corrupt-v2', ...fields.map(tagged)]);
  return createHash('sha256').update(canonical).digest('hex');
}

export interface AuditChainVerdict {
  ok: boolean;
  checked: number;
  brokenAt?: string;
  reason?: string;
}

export function verifyAuditChain(events: AuditEvent[]): AuditChainVerdict {
  // Stored newest-first; verify oldest-first. Empty/unhashed/corrupt
  // is unmeasured and FAILS — it is never "verified" (batch 37).
  if (!Array.isArray(events) || events.length === 0) {
    return { ok: false, checked: 0, reason: 'audit chain is empty — unmeasured, not verified' };
  }
  if (events.length > 5000) {
    return { ok: false, checked: 0, reason: 'audit chain oversized — bounded chains only, unmeasured' };
  }
  const ordered = [...events].reverse();
  const seenIds = new Set<string>();
  let prev = '';
  let checked = 0;
  for (const raw of ordered) {
    let e: AuditEvent | null;
    let id: string | undefined;
    try {
      e = raw as AuditEvent | null;
      // Snapshot fields once: a throwing getter fails closed here.
      if (e && typeof e === 'object') {
        e = { id: e.id, timestamp: e.timestamp, stage: e.stage,
          action: e.action, why: e.why, evidence: e.evidence,
          model: e.model, costUsd: e.costUsd, costInr: e.costInr,
          prevHash: e.prevHash, hash: e.hash } as AuditEvent;
      }
      id = safeBrokenId78(e?.id);
    } catch {
      return { ok: false, checked, reason: 'audit event is corrupt (unreadable) — unmeasured, not verified' };
    }
    const broken = (reason: string): AuditChainVerdict => ({
      ok: false, checked, ...(id ? { brokenAt: id } : {}), reason,
    });
    if (!e || typeof e !== 'object' || !id) return broken('audit event is corrupt (missing id)');
    if (seenIds.has(id)) return broken('duplicate audit event id — chain ambiguous, unmeasured');
    seenIds.add(id);
    if (typeof e.hash !== 'string' || !/^[0-9a-f]{64}$/.test(e.hash)) {
      return broken('audit event has no valid hash — unhashed events are unmeasured, not verified');
    }
    for (const f of ['timestamp', 'stage', 'action', 'why', 'evidence'] as const) {
      if (typeof e[f] !== 'string') return broken(`audit event ${f} is corrupt`);
    }
    const ts = Date.parse(e.timestamp);
    if (!Number.isFinite(ts) || ts > Date.now() + 5 * 60_000 || ts < Date.parse('2020-01-01')) {
      return broken('audit event timestamp is corrupt or forged (future/pre-2020) — unmeasured');
    }
    if (unsafeText78(e.stage, 120) || unsafeText78(e.action, 300)
      || unsafeText78(e.why, 1000) || unsafeText78(e.evidence, 1000)
      || (e.model !== undefined && unsafeText78(e.model, 120))) {
      return broken('audit event text is unsafe (guarantee/clearance/identifier) — withheld, not verified');
    }
    if (e.model !== undefined && typeof e.model !== 'string') return broken('audit event model is corrupt');
    for (const f of ['costUsd', 'costInr'] as const) {
      if (!isFiniteNumber(e[f]) || e[f] < 0 || e[f] > (f === 'costUsd' ? 10_000 : 1_000_000)) {
        return broken(`audit event ${f} is corrupt (non-finite/negative cost is unmeasured)`);
      }
    }
    if (e.prevHash !== undefined && typeof e.prevHash !== 'string') {
      return broken('audit event prevHash is corrupt');
    }
    checked++;
    if ((e.prevHash ?? '') !== prev || auditEventHash(e) !== e.hash) {
      return { ok: false, checked, ...(id ? { brokenAt: id } : {}), reason: 'audit chain hash/link mismatch' };
    }
    prev = e.hash;
  }
  return { ok: true, checked };
}

const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u0000-\u001f\u007f]/;
const saneCount = (v: unknown): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1_000_000 ? v : null;

export function healthPayload(input: {
  version: string;
  uptimeSec: number;
  profileCount: number;
  knowledgeCount: number;
  providerConfigured: boolean;
  storageReady: boolean;
  now?: Date;
}) {
  let src: Record<string, unknown>;
  try {
    const raw = (input ?? {}) as Record<string, unknown>;
    src = { version: raw.version, uptimeSec: raw.uptimeSec,
      profileCount: raw.profileCount, knowledgeCount: raw.knowledgeCount,
      providerConfigured: raw.providerConfigured,
      storageReady: raw.storageReady, now: raw.now };
  } catch {
    src = {};
  }
  const version =
    typeof src.version === 'string' && src.version.trim()
      && src.version.trim().length <= 64 && !INVISIBLE.test(src.version)
      && !unsafeText78(src.version.trim(), 64)
      && /^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(src.version.trim())
      ? src.version.trim()
      : 'unknown';
  const uptimeOk =
    isFiniteNumber(src.uptimeSec) && src.uptimeSec >= 0 && src.uptimeSec <= 31_536_000;
  const profileCount = saneCount(src.profileCount);
  const knowledgeCount = saneCount(src.knowledgeCount);
  const storageReady = src.storageReady === true;
  const providerConfigured = src.providerConfigured === true;
  const nowOk = src.now instanceof Date && Number.isFinite(src.now.getTime())
    && Math.abs(src.now.getTime() - Date.now()) <= 5 * 60_000;
  const now = nowOk ? (src.now as Date) : new Date();
  const clockForged = src.now !== undefined && !nowOk;
  const evidenceOk = uptimeOk && profileCount !== null && knowledgeCount !== null && version !== 'unknown' && !clockForged;
  return {
    status: storageReady && evidenceOk ? 'ready' : 'degraded',
    service: 'proofcut',
    version,
    checkedAt: now.toISOString(),
    uptimeSec: uptimeOk ? Math.floor(src.uptimeSec as number) : 0,
    evidence: {
      distilledProfilesInRepo: profileCount ?? 0,
      knowledgeBookEntries: knowledgeCount ?? 0,
    },
    checks: {
      storage: storageReady ? 'ready' : 'unavailable',
      provider: providerConfigured ? 'configured' : 'not-configured',
      ...(evidenceOk ? {} : { evidence: 'unmeasured — corrupt health input, counts not trusted' }),
    },
    note: 'Provider configured is not live generation proof; no secrets are exposed.',
  };
}
