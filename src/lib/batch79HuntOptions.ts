// Batch 79 hunt — fresh problem hunt of server trust modules
// not in the batch78 owner set (searchApiFetch/providerHealth/
// jobDeadline/sourcingDeadline untouched here; agencyApprovalToken
// hunted batch75, engineRegistry batch69 — both skipped).
// Probes in-memory only, fake numbers; no network/provider/store.
// Guards only: owners NOT edited; BATCH79_OWNER_FIXES ranks
// source fixes worst-first. Dry, fail-closed, providerCalls 0,
// publishes false, licence verbatim, approval gate untouched.
// Options NAMES ONLY.
// Probed real defects (evidence in batch79Hunt.test.ts):
// pinnedDownloadFetch strips only a fixed sensitive-header list
// on cross-host redirects — x-goog-api-key/x-rapidapi-key ride
// to the redirect target, auth=/sig= query secrets ride too,
// label guarantee+Bengali-phone echoes into disclosure, a raw
// injected-fetch throw propagates guarantee/phone/Bearer text,
// and timeoutMs/maxBytes have no upper bound. dnsPin allows
// fec0::/10 site-local, 2001:20::/28 ORCHID, 2001:2::/48
// benchmarking and 3fff::/20 documentation answers (block
// reason null), echoes the full URL incl. ?key= secret and
// guarantee-phone text in the plan, a year-2999 nowISO mints a
// 2999 pin, and resolver error text echoes into blocks.
// makeReelJobs accepts guarantee+Bengali-phone creatorId and
// idempotencyKey verbatim, a 2999 clock stamps createdAt 2999,
// serializeMakeReelJob echoes guarantee-phone body/message/
// attempt text with 2000 attempts + 2000 events unbounded and
// throws on a getter result. providerVerification restores
// 'Working' for a phone-number provider id, keeps guarantee-
// phone detail, a 2099 clock reads a 2098 verification fresh,
// apply maps 2000 providers unbounded and throws on getter id.
import { planPinnedFetch, ipv6PinBlockReason } from '../../server/dnsPin';
import { fetchPinnedDownload } from '../../server/pinnedDownloadFetch';
import { serializeMakeReelJob } from '../../server/makeReelJobs';
import { applyProviderVerifications } from '../../server/providerVerification';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[]): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings: [], value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/u;
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
export function sensitiveHit79(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit79(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const guarded = async <T>(
  fn: () => Promise<StrictResult<T>> | StrictResult<T>, why: string,
): Promise<StrictResult<T>> => {
  try { return await fn(); } catch { return block([why]); }
};
const outGate = (v: unknown, max: number): boolean => {
  let text: string | undefined;
  try { text = JSON.stringify(v); } catch { return false; }
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = foldDigits(text).replace(/:\d{7,}(?=[,}])/g, ':0')
    .replace(/\d+\.\d+\.\d+\.\d+/g, '0')
    .replace(/[0-9a-f]{0,4}(:[0-9a-f]{0,4}){2,}/gi, '0')
    .replace(/\d+\.\d+/g, '0')
    .replace(/\d{4}-\d{2}-\d{2}/g, '0')
    .replace(/[0-9a-f]{32,}/gi, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !SPELLED.test(text) && !GUARANTEE.test(text)
    && !CLEARANCE.test(text) && !/\b(NaN|Infinity)\b/.test(text);
};
const numIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const slug = (v: unknown, max = 64): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
  && v.replace(/\D/g, '').length < 9;
const clockOk = (v: unknown): v is number =>
  numIn(v, Date.now() - 5 * 60_000, Date.now() + 5 * 60_000);
const urlGate = (v: unknown): v is string => {
  if (typeof v !== 'string' || v.length > 2048 || INVISIBLE.test(v)
    || sensitiveHit79(v) || GUARANTEE.test(v) || CLEARANCE.test(v)) return false;
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    for (const name of u.searchParams.keys()) {
      if (/^(key|api[_-]?key|token|access[_-]?token|secret|password|auth|sig|signature)$/i.test(name)) return false;
    }
    return true;
  } catch { return false; }
};

// 1. pinnedDownloadFetch — cross-host key headers/query ride,
// label echo, raw throw leak, unbounded timeout/maxBytes.
const SENSITIVE_HEADER = /(api[_-]?key|auth|token|secret|cookie|credential|password)/i;
export async function strictPinnedDownload(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(async () => {
    if (!isRec(params) || !urlGate(params.url)
      || !textGate(params.label, 120)
      || !numIn(params.timeoutMs, 1, 120_000)
      || !numIn(params.maxBytes, 1, 25 * 1024 * 1024)
      || !Array.isArray(params.headerNames) || params.headerNames.length > 32
      || params.headerNames.some((h) => typeof h !== 'string'
        || h.length > 64 || SENSITIVE_HEADER.test(h))) {
      return block(['pinned download corrupt/leak — owner rides x-goog-api-key style headers and auth/sig query secrets cross-host, echoes guarantee-phone labels, propagates raw fetch throws and bounds neither timeout nor maxBytes']);
    }
    // Injected in-memory fake only: zero network, fetchReady false.
    const fakeFetch = (async () => ({
      status: 200, ok: true,
      headers: { get: () => null },
      arrayBuffer: async () => new TextEncoder().encode('ok').buffer,
    })) as never;
    const r = await fetchPinnedDownload(params.url as string, {
      label: params.label as string,
      timeoutMs: params.timeoutMs as number,
      maxBytes: params.maxBytes as number,
      fetchImpl: fakeFetch,
    });
    const value = {
      ok: r.ok, status: r.status, finalHost: r.finalHost,
      transport: r.transport, fetchReady: r.fetchReady,
      disclosure: r.disclosure,
    };
    if (!outGate(value, 10_000)) return block(['pinned download withheld']);
    return pass(value, ['injected transport is unpinned — fetchReady stays false']);
  }, 'pinned download corrupt (throwing input) — withheld');
}

// 2. dnsPin — site-local/ORCHID/benchmark/documentation IPv6
// allowed, URL secret echo, 2999 pin, resolver error echo.
const EXTRA_V6_BLOCK = /^(fec[0-9a-f]|2001:0?20|2001:0?2:|3fff):/i;
export async function strictPlanPinnedFetch(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(async () => {
    if (!isRec(params) || !urlGate(params.url) || !clockOk(params.nowMs)
      || typeof params.answerAddress !== 'string'
      || params.answerAddress.length > 64
      || (params.answerFamily !== 4 && params.answerFamily !== 6)
      || !numIn(params.ttlSec, 0, 300)
      || (params.answerFamily === 6
        && (ipv6PinBlockReason(params.answerAddress) !== null
          || EXTRA_V6_BLOCK.test(params.answerAddress)))) {
      return block(['dns pin corrupt/echo/forged-clock — owner allows fec0 site-local, ORCHID, benchmarking and 3fff documentation answers, echoes the full URL with query secrets, and a 2999 clock mints a 2999 pin']);
    }
    const plan = await planPinnedFetch({
      url: params.url as string,
      nowISO: new Date(params.nowMs as number).toISOString(),
      resolver: async () => [{
        address: params.answerAddress as string,
        family: params.answerFamily as 4 | 6,
        ttlSec: params.ttlSec as number,
      }],
    });
    const value = {
      planReady: plan.planReady, fetchReady: plan.fetchReady,
      hostname: plan.hostname, pinnedAddress: plan.pinnedAddress,
      pinExpiresAtISO: plan.pinExpiresAtISO, blocks: plan.blocks,
    };
    if (!plan.planReady || !outGate(value, 10_000)) {
      return block(['dns pin plan not ready — unmeasured, not fetchable']);
    }
    return pass(value, ['plan only — fetchReady stays false, licence untouched']);
  }, 'dns pin corrupt (throwing input) — withheld');
}

// 3. makeReelJobs — guarantee-phone creator/idempotency, 2999
// createdAt, serialize echo + unbounded attempts/events, getter.
export async function strictSerializeMakeReelJob(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params) || !slug(params.creatorId, 120)
      || GUARANTEE.test(params.creatorId as string)
      || (params.idempotencyKey !== undefined
        && !textGate(params.idempotencyKey, 128))
      || !textGate(params.stage, 120)
      || !textGate(params.message, 300)
      || !textGate(params.bodyNote, 300)
      || !slug(params.attemptProvider, 64)
      || GUARANTEE.test(params.attemptProvider as string)
      || !Number.isInteger(params.attemptCount)
      || !numIn(params.attemptCount, 0, 50)
      || !Number.isInteger(params.eventCount)
      || !numIn(params.eventCount, 0, 200)
      || !clockOk(params.nowMs) || !clockOk(params.createdAtMs)) {
      return block(['make-reel job corrupt/echo/forged-clock/unbounded — owner stores guarantee-phone creator and idempotency keys, stamps 2999 createdAt, and serializes guarantee-phone text with unbounded attempts/events']);
    }
    const nowMs = params.nowMs as number;
    const value = serializeMakeReelJob({
      id: 'job-strict-1', creatorId: params.creatorId as string,
      status: 'done', createdAt: params.createdAtMs as number,
      finishedAt: nowMs,
      progress: {
        stage: params.stage as string, progress: 100,
        message: params.message as string, updatedAt: nowMs,
      },
      providerAttempts: Array.from(
        { length: params.attemptCount as number },
        () => ({
          stage: 'script', provider: params.attemptProvider as string,
          model: 'model-a', status: 'ok' as const, ms: 12,
        })),
      events: Array.from({ length: params.eventCount as number },
        () => ({ kind: 'stage' })) as never,
      kind: 'generation',
      result: { statusCode: 200, body: { note: params.bodyNote as string } },
      ...(params.idempotencyKey !== undefined
        ? { idempotencyKey: params.idempotencyKey as string } : {}),
    }, nowMs);
    if (!outGate(value, 50_000)) return block(['serialized job withheld']);
    return pass(value, ['poll payload only — approval gate unchanged']);
  }, 'make-reel job corrupt (throwing input) — withheld');
}

// 4. providerVerification — phone provider id reads Working,
// guarantee-phone detail kept, 2099 clock fresh, unbounded apply.
export async function strictApplyProviderVerification(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params) || !slug(params.providerId, 64)
      || GUARANTEE.test(params.providerId as string)
      || !textGate(params.detail, 300)
      || !clockOk(params.nowMs)
      || !numIn(params.verifiedAtMs,
        (params.nowMs as number) - 7 * 24 * 60 * 60_000,
        (params.nowMs as number) + 5 * 60_000)
      || !Number.isInteger(params.providerCount)
      || !numIn(params.providerCount, 1, 511)
      || !numIn(params.latencyMs, 0, 600_000)
      || !Number.isInteger(params.httpStatus)
      || !numIn(params.httpStatus, 100, 599)) {
      return block(['provider verification corrupt/echo/forged-clock/unbounded — owner restores Working for a phone-number provider id, keeps guarantee-phone detail, reads a 2098 verification fresh at a 2099 clock and maps providers unbounded']);
    }
    const nowMs = params.nowMs as number;
    const verifiedAt = new Date(params.verifiedAtMs as number).toISOString();
    const applied = applyProviderVerifications(
      [{ id: params.providerId, configured: true,
        status: 'Not connected yet', detail: params.detail }] as never,
      new Map([[params.providerId as string, {
        providerId: params.providerId as string, verifiedAt,
        latencyMs: params.latencyMs as number,
        httpStatus: params.httpStatus as number, configured: true,
      }]]),
      nowMs,
    );
    const value = { provider: applied[0] ?? null };
    if (!applied[0] || !outGate(value, 10_000)) {
      return block(['provider verification withheld — unmeasured, not working']);
    }
    return pass(value, ['verification memory only — presence of a key is never verification']);
  }, 'provider verification corrupt (throwing input) — unmeasured');
}

export const BATCH79_OWNER_FIXES: string[] = [
  '1. pinnedDownloadFetch: strip sensitive headers by shape (x-goog-api-key, x-rapidapi-key and any *api-key*/auth/token/secret header) and auth/sig/signature query params on cross-host redirects — today they ride to the redirect target; screen label text, wrap injected-fetch throws in a redacted message, and bound timeoutMs/maxBytes above.',
  '2. dnsPin: block fec0::/10 site-local, 2001:20::/28 ORCHID, 2001:2::/48 benchmarking and 3fff::/20 documentation IPv6 answers; never echo the full URL (query secrets) or resolver error text in plans/blocks; reject forged nowISO clocks instead of minting year-2999 pins.',
  '3. makeReelJobs: screen creatorId/idempotencyKey/stage/message/body/attempt text (guarantee+Bengali-phone stored and serialized today), reject forged store clocks (2999 createdAt today), bound serializeMakeReelJob attempts/events, and fail closed on getter job records instead of throwing.',
  '4. providerVerification: reject phone-shaped and guarantee provider ids, screen detail text, reject forged clocks beyond a sane window (a 2099 clock reads 2098 fresh today), bound provider/verification counts, and fail closed on getter rows instead of throwing.',
];

export type Batch79QuotaLane = 'critique' | 'stt';
export interface Batch79QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch79QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch79QuotaLane[], licenceNote: string): Batch79QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH79_HUNT_QUALITY_SPECS: Batch79QualitySpec[] = [
  spec('kelp-forest-sway-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned kelp-forest footage; any stock licence verbatim, never cleared'),
  spec('salt-flat-mirage-reveal', 'retention/originality',
    ['stt', 'critique'], 'creator-owned salt-flat footage; any stock licence verbatim, never cleared'),
  spec('glacier-melt-stream-reveal', 'hook/saveability',
    ['critique'], 'creator-owned glacier footage; any stock licence verbatim, never cleared'),
  spec('canyon-echo-dusk-reveal', 'creator material/retention',
    ['critique'], 'creator-owned canyon footage; any stock licence verbatim, never cleared'),
];
