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
 *
 * Batch 38 (owner fix 4 from batch37Options): every row is validated
 * at source, on load, on record AND on apply (a hand-built Map cannot
 * bypass the file checks). A future/garbage verifiedAt never reads
 * fresh and never restores "Working"; `configured` must be a real
 * boolean (the string "false" is corrupt, not true); duplicate rows
 * for one provider poison that provider instead of last-wins;
 * provider ids are slugs ("../../etc" is not a seat); latency and
 * HTTP status are bounded. Corrupt rows fail closed: the seat simply
 * shows as not verified and must be re-tested.
 *
 * Batch 80 (owner fix 4 from batch79HuntOptions): a phone-shaped or
 * guarantee/clearance provider id was still a valid slug, so it
 * restored "Working" and echoed guarantee-phone detail; a year-2099
 * injected clock read a 2098 verification fresh (the old sane-clock
 * bound was merely "before 2100"); apply mapped provider rows
 * unbounded; and a getter id threw out of apply. Now sensitive ids
 * are invalid everywhere (load/record/apply — never Working, never
 * verified, id/detail withheld generic in apply output), clocks
 * forged beyond a small skew past the real clock fail closed
 * (stale / nothing restored; past injected test clocks keep working
 * — against the real clock they can only make a verification look
 * older, never fresher), entries are capped refuse-new at
 * MAX_PROVIDER_VERIFICATION_ENTRIES on load, record and apply
 * (known seats still update; a flood cannot evict a real seat), and
 * every entry point reads fields getter-safely and fails closed
 * instead of throwing.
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
/** Cap on stored/applied entries; new ids beyond it are refused. */
export const MAX_PROVIDER_VERIFICATION_ENTRIES = 512;

const PROVIDER_SLUG = /^[a-z0-9][a-z0-9._-]*$/i;
const MAX_LATENCY_MS = 600_000;
const CLOCK_SKEW_MS = 5 * 60_000;
const MAX_DETAIL_CHARS = 2_000;
const MAX_SCAN_CHARS = 10_000;
const MAX_FILE_BYTES = 1_048_576;
const GENERIC_DETAIL = 'Provider detail withheld.';
const WITHHELD_ID = 'withheld-provider';

const DIGIT_BASES80 = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits80 = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES80) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });

/**
 * Guarantee/clearance wording, or a phone/email/spelled-digit run in
 * any digit script. Valid IPv4 dotted-quads and ISO dates in
 * transport detail are not phones and stay readable.
 */
function sensitiveText80(text: string): boolean {
  if (/guarante|guar[a4]nte|clearance/i.test(text)) return true;
  if (/\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i.test(text)) {
    return true;
  }
  const scan = foldDigits80(text)
    .replace(/\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?\b/g, '0')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g,
      (m) => (m.split('.').every((o) => Number(o) <= 255) ? '0' : m));
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    || (scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}

/**
 * A seat id must be a plain slug and never phone-shaped (9+ digits
 * however split — legit seat ids carry at most a digit or two) or
 * guarantee/clearance wording, leet included.
 */
function validProviderId80(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= 64 &&
    PROVIDER_SLUG.test(id) &&
    id.replace(/\D/g, '').length < 9 &&
    !sensitiveText80(id)
  );
}

/**
 * Finite clock, not forged into the future. Past readings are
 * honoured (injected test clocks); a reading beyond a small skew
 * past the real clock — 2099 included — is corrupt, so nothing
 * reads fresh against it.
 */
function saneNow(nowMs: unknown): nowMs is number {
  return (
    typeof nowMs === 'number' &&
    Number.isFinite(nowMs) &&
    nowMs > 0 &&
    nowMs <= Date.now() + CLOCK_SKEW_MS
  );
}

function validLatency(v: unknown): v is number | null {
  return (
    v === null ||
    v === undefined ||
    (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_LATENCY_MS)
  );
}

function validHttpStatus(v: unknown): v is number | null {
  return (
    v === null ||
    v === undefined ||
    (typeof v === 'number' && Number.isInteger(v) && v >= 100 && v <= 599)
  );
}

/**
 * Validate one verification row against the clock. Returns the
 * normalized row, or null when anything is corrupt/forged:
 * phone/guarantee or non-slug id, garbage or FUTURE verifiedAt,
 * non-boolean configured, or out-of-bounds latency/httpStatus.
 * Getter fields fail closed (null), never throw. verifiedAt is
 * canonicalized to ISO so a parseable-but-decorated string cannot
 * echo through lastVerifiedAt.
 */
function validVerification(
  row: unknown,
  nowMs: number,
): ProviderVerification | null {
  try {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
    const { providerId, verifiedAt, latencyMs, httpStatus, configured } =
      row as Record<string, unknown>;
    if (!validProviderId80(providerId)) return null;
    if (typeof verifiedAt !== 'string' || verifiedAt.length > 64) return null;
    const t = Date.parse(verifiedAt);
    if (!Number.isFinite(t) || t <= 0 || t > nowMs) return null; // garbage or future: never fresh
    // Only a configured seat can verify as Working: "false" (string)
    // is corrupt, and boolean false proves nothing about a live seat.
    if (configured !== true) return null;
    if (!validLatency(latencyMs) || !validHttpStatus(httpStatus)) return null;
    return {
      providerId,
      verifiedAt: new Date(t).toISOString(),
      latencyMs: (latencyMs as number | null | undefined) ?? null,
      httpStatus: (httpStatus as number | null | undefined) ?? null,
      configured,
    };
  } catch {
    return null;
  }
}

export function providerVerificationPath(): string {
  try {
    return (
      process.env.PROOFCUT_PROVIDER_HEALTH_PATH?.trim() ||
      path.resolve(process.cwd(), 'data', 'provider-verifications.json')
    );
  } catch {
    return path.resolve(process.cwd(), 'data', 'provider-verifications.json');
  }
}

export function loadProviderVerifications(
  filePath: string = providerVerificationPath(),
  nowMs: number = Date.now()
): Map<string, ProviderVerification> {
  const out = new Map<string, ProviderVerification>();
  if (!saneNow(nowMs)) return out; // corrupt/forged clock: nothing reads fresh
  if (typeof filePath !== 'string' || !filePath || filePath.length > 4096) return out;
  try {
    if (fs.statSync(filePath).size > MAX_FILE_BYTES) return out;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
    const rows = Array.isArray(raw) ? raw : [];
    const seen = new Set<string>();
    const poisoned = new Set<string>();
    for (const row of rows) {
      let id: unknown;
      try {
        id = row && typeof row === 'object' && !Array.isArray(row)
          ? (row as Record<string, unknown>).providerId
          : undefined;
      } catch {
        id = undefined;
      }
      if (typeof id === 'string') {
        // Duplicate rows for one seat are ambiguous (an approved
        // first row must not mask a later one, or vice versa):
        // neither wins.
        if (seen.has(id)) poisoned.add(id);
        seen.add(id);
      }
      const valid = validVerification(row, nowMs);
      if (!valid || out.has(valid.providerId)) continue;
      // Bounded refuse-new: first seats keep their place, a flood
      // of later ids cannot evict a real verification.
      if (out.size >= MAX_PROVIDER_VERIFICATION_ENTRIES) continue;
      out.set(valid.providerId, valid);
    }
    for (const id of poisoned) out.delete(id);
    return out;
  } catch {
    return new Map();
  }
}

export function recordProviderVerification(
  result: Pick<ProviderProbeResult, 'id' | 'status' | 'checkedAt' | 'latencyMs' | 'httpStatus' | 'configured'>,
  filePath: string = providerVerificationPath(),
  nowMs: number = Date.now()
): ProviderVerification | null {
  try {
    if (!result || typeof result !== 'object' || !saneNow(nowMs)) return null;
    if (typeof filePath !== 'string' || !filePath || filePath.length > 4096) return null;
    const { id, status, checkedAt, latencyMs, httpStatus, configured } = result;
    if (status !== 'Working') return null;
    const entry = validVerification(
      {
        providerId: id,
        // A missing checkedAt means "just probed"; a present one must
        // be a real, non-future timestamp — garbage is never stored.
        verifiedAt:
          checkedAt === undefined || checkedAt === null || checkedAt === ''
            ? new Date(nowMs).toISOString()
            : checkedAt,
        latencyMs: latencyMs ?? null,
        httpStatus: httpStatus ?? null,
        configured,
      },
      nowMs,
    );
    if (!entry) return null;
    const all = loadProviderVerifications(filePath, nowMs);
    // Bounded refuse-new: a new seat at the cap is refused, known
    // seats still update, nothing is evicted to make room.
    if (!all.has(entry.providerId) && all.size >= MAX_PROVIDER_VERIFICATION_ENTRIES) {
      return null;
    }
    all.set(entry.providerId, entry);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify([...all.values()], null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
    return entry;
  } catch {
    return null; // getter params / IO failure: fail closed, never throw
  }
}

export function isVerificationStale(verifiedAt: string, nowMs: number = Date.now()): boolean {
  try {
    // Corrupt/forged clock, garbage timestamp, or a future
    // timestamp all read stale/untrusted — never fresh.
    if (!saneNow(nowMs) || typeof verifiedAt !== 'string' || verifiedAt.length > 64) {
      return true;
    }
    const t = Date.parse(verifiedAt);
    return !Number.isFinite(t) || t <= 0 || t > nowMs
      || nowMs - t > PROVIDER_VERIFICATION_STALE_MS;
  } catch {
    return true;
  }
}

/** Screened, bounded detail; sensitive/unreadable -> generic. */
function screenDetail80(v: unknown): string {
  if (typeof v !== 'string') return GENERIC_DETAIL;
  if (!v) return '';
  if (v.length > MAX_SCAN_CHARS || sensitiveText80(v)) return GENERIC_DETAIL;
  return v.slice(0, MAX_DETAIL_CHARS);
}

function placeholderRow80(): ProviderProbeResult {
  return {
    id: WITHHELD_ID, name: 'Provider withheld', category: 'llm',
    status: 'Not connected yet', envVar: '', configured: false,
    maskedKey: null, commercialNote: '', detail: GENERIC_DETAIL,
    checkedAt: new Date(0).toISOString(),
  };
}

const safeRead80 = (obj: object, key: string): unknown => {
  try {
    return (obj as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
};

/**
 * A provider row safe to ship: sensitive id withheld generic,
 * detail and every other string field screened, verification
 * claims stripped (re-added only from a validated entry), nested
 * or unreadable values dropped. Getter rows degrade to a minimal
 * row built from individually safe reads — never a throw, never
 * an echo of the throwing field.
 */
function sanitizeProviderRow80(
  p: unknown,
): { row: ProviderProbeResult; validId: boolean } {
  if (!p || typeof p !== 'object' || Array.isArray(p)) {
    return { row: placeholderRow80(), validId: false };
  }
  let copy: Record<string, unknown> | null = null;
  try {
    copy = { ...(p as Record<string, unknown>) };
  } catch {
    copy = null;
  }
  if (!copy) {
    const id = safeRead80(p, 'id');
    const validId = validProviderId80(id);
    const status = safeRead80(p, 'status');
    const row = {
      ...placeholderRow80(),
      id: validId ? id : WITHHELD_ID,
      configured: safeRead80(p, 'configured') === true,
      status: typeof status === 'string' && status.length <= 64
        && !sensitiveText80(status) ? status : 'Not connected yet',
      detail: screenDetail80(safeRead80(p, 'detail')),
    } as ProviderProbeResult;
    return { row, validId };
  }
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(copy)) {
    if (key.length > 64 || sensitiveText80(key)) continue;
    // Verification claims are re-derived below, never carried in.
    if (key === 'lastVerifiedAt' || key === 'verificationStale') continue;
    if (typeof value === 'string') {
      out[key] = value.length > MAX_SCAN_CHARS || sensitiveText80(value)
        ? (key === 'detail' ? GENERIC_DETAIL : 'withheld')
        : value.slice(0, MAX_DETAIL_CHARS);
    } else if (typeof value === 'number') {
      // Bounded known numbers only; a 9+ digit number is phone-shaped.
      if (!Number.isFinite(value) || Math.abs(value) >= 100_000_000) continue;
      if (key === 'latencyMs' && !validLatency(value)) continue;
      if (key === 'httpStatus' && !validHttpStatus(value)) continue;
      out[key] = value;
    } else if (typeof value === 'boolean' || value === null) {
      out[key] = value;
    }
    // Nested objects/arrays/functions are dropped, not echoed.
  }
  const validId = validProviderId80(copy.id);
  out.id = validId ? copy.id : WITHHELD_ID;
  out.configured = copy.configured === true;
  out.status = typeof copy.status === 'string' && copy.status.length <= 64
    && !sensitiveText80(copy.status) ? copy.status : 'Not connected yet';
  out.detail = screenDetail80(copy.detail);
  return { row: out as unknown as ProviderProbeResult, validId };
}

/**
 * Merge persisted verifications into provider rows. Fresh verification
 * (<=7 days, key still configured as at verification time) restores
 * "Working" with a last-verified label; stale verification is shown
 * honestly as last-verified + retest, never as currently working.
 * Rows are re-validated here, so a forged/future/phone/guarantee or
 * string-configured row restores nothing even if it bypassed
 * loadProviderVerifications. At most
 * MAX_PROVIDER_VERIFICATION_ENTRIES rows are applied (extras are
 * refused, not mapped unbounded), a forged clock or non-Map
 * verifications fail closed (nothing restored, "Working"
 * downgraded), and getter rows/entries fail closed without
 * throwing. A clean configured row already "Working" from a live
 * probe keeps that status when no verification entry applies.
 */
export function applyProviderVerifications(
  providers: ProviderProbeResult[],
  verifications: Map<string, ProviderVerification> = loadProviderVerifications(),
  nowMs: number = Date.now()
): ProviderProbeResult[] {
  try {
    if (!Array.isArray(providers)) return [];
    let length: number;
    try {
      length = providers.length;
    } catch {
      return [];
    }
    const count = Math.min(
      Number.isFinite(length) && length > 0 ? Math.floor(length) : 0,
      MAX_PROVIDER_VERIFICATION_ENTRIES,
    );
    let mapOk = false;
    try {
      mapOk = verifications instanceof Map;
    } catch {
      mapOk = false;
    }
    const trusted = mapOk && saneNow(nowMs);
    const out: ProviderProbeResult[] = [];
    for (let i = 0; i < count; i++) {
      let p: unknown;
      try {
        p = providers[i];
      } catch {
        p = undefined;
      }
      const { row, validId } = sanitizeProviderRow80(p);
      if (!validId || !trusted || row.configured !== true) {
        out.push(row.status === 'Working'
          ? { ...row, status: 'Not connected yet' }
          : row);
        continue;
      }
      let entryRaw: unknown;
      let entryUnreadable = false;
      try {
        entryRaw = verifications.get(row.id);
      } catch {
        entryUnreadable = true;
      }
      const v = entryUnreadable ? null : validVerification(entryRaw, nowMs);
      if (!v || v.providerId !== row.id) {
        // An unreadable entry might have been a stale one that
        // downgrades "Working" — fail closed rather than keep it.
        out.push(entryUnreadable && row.status === 'Working'
          ? { ...row, status: 'Not connected yet' }
          : row);
        continue;
      }
      const dateLabel = v.verifiedAt.slice(0, 10);
      const detail = row.detail;
      const latencyMs = validLatency(row.latencyMs) && row.latencyMs !== null
        && row.latencyMs !== undefined ? row.latencyMs : v.latencyMs ?? undefined;
      if (isVerificationStale(v.verifiedAt, nowMs)) {
        out.push({
          ...row,
          status: row.status === 'Working' ? 'Not connected yet' : row.status,
          lastVerifiedAt: v.verifiedAt,
          verificationStale: true,
          latencyMs,
          detail: detail
            ? `${detail} Last verified ${dateLabel} — that check is stale, click Test to re-verify.`
            : `Last verified ${dateLabel} — that check is stale, click Test to re-verify.`,
        });
        continue;
      }
      out.push({
        ...row,
        status: 'Working',
        lastVerifiedAt: v.verifiedAt,
        verificationStale: false,
        latencyMs,
        httpStatus: validHttpStatus(row.httpStatus) && row.httpStatus !== null
          && row.httpStatus !== undefined ? row.httpStatus : v.httpStatus ?? undefined,
        detail: detail.includes(`Last verified ${dateLabel}`)
          ? detail
          : detail
            ? `${detail} Last verified ${dateLabel}.`
            : `Last verified ${dateLabel}.`,
      });
    }
    return out;
  } catch {
    return [];
  }
}
