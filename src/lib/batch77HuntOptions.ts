// Batch 77 hunt — fresh problem hunt of server trust modules
// not in the batch77 owner set (deliveryAuth/costLedger/
// apiAuth/apiGuard/rateLimit/agencyAuditExport/postingPackage/
// uploadLicenceAck untouched here). Probes in-memory only, fake
// numbers; no store/data/provider/network. Guards only: owners
// NOT edited; BATCH77_OWNER_FIXES ranks source fixes worst-first.
// Dry, fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch77Hunt.test.ts):
// workspaceIdentity resolves a 1-char token 'x' to its user,
// accepts a Bengali-digit phone as userId, parses 100k users
// unbounded, and parse/resolve/role/authorize throw on getter
// or missing config instead of failing closed. opsHealth
// healthPayload echoes a guarantee+Bengali-phone version and
// reads ready with checkedAt year 2999, verifyAuditChain
// verifies a year-2999 guarantee/rights-cleared event with
// $1e12 cost, duplicate-id reason echoes the forged id, and
// getters throw. resourceGuards checkUploadCapacity ships a
// caller formatMb guarantee-phone string in its error and
// throws when formatMb/freeBytes getters throw. plainError
// ships a spelled-out phone number verbatim (digit scripts
// fold, spelled do not). setupChecks envValueUsable counts
// 'guaranteed rights cleared', a Bengali phone, '<your-key>'
// and 'demo-key-123456' as usable keys. store spend summary
// throws on getter auditLog (computeWorkspaceDaySpendUsd).
import {
  parseIdentityConfig, authorizeIdentity,
} from '../../server/workspaceIdentity';
import { healthPayload, verifyAuditChain } from '../../server/opsHealth';
import { checkUploadCapacity } from '../../server/resourceGuards';
import { plainErrorMessage } from '../../server/plainError';
import { envValueUsable } from '../../server/setupChecks';
import { computeWorkspaceSpendSummary } from '../../server/store';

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
export function sensitiveHit77(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit77(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const guarded = <T>(fn: () => StrictResult<T>, why: string): StrictResult<T> => {
  try { return fn(); } catch { return block([why]); }
};
const outGate = (v: unknown, max: number): boolean => {
  let text: string | undefined;
  try { text = JSON.stringify(v); } catch { return false; }
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = foldDigits(text).replace(/:\d{7,}(?=[,}])/g, ':0')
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

// 1. workspaceIdentity — 1-char token resolves, phone userId,
// 100k users unbounded, getters/missing cfg throw.
export function strictIdentityAuthorize(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const env = isRec(params) ? params.env : null;
    const tokens = isRec(env) ? env.PROOFCUT_USER_TOKENS : undefined;
    const members = isRec(env) ? env.PROOFCUT_WORKSPACE_MEMBERS : undefined;
    const entriesOk = (raw: unknown, sep: string, fields: number): boolean =>
      raw === undefined || (typeof raw === 'string' && raw.length <= 20_000
        && raw.split(sep).filter((p) => p.trim()).length <= 200
        && raw.split(sep).filter((p) => p.trim()).every((p) => {
          const f = p.split(':').map((s) => s.trim());
          return f.length === fields && slug(f[0])
            && (fields === 2
              // Identity tokens need real entropy length.
              ? f[1].length >= 16 && f[1].length <= 512 && !INVISIBLE.test(f[1])
              : slug(f[1]) && ['viewer', 'editor', 'owner'].includes(f[2]));
        }));
    if (!isRec(params) || !isRec(env)
      || !entriesOk(tokens, ',', 2) || !entriesOk(members, ';', 3)
      || !['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(params.method as string)
      || typeof params.path !== 'string' || params.path.length > 2048
      || !params.path.startsWith('/') || INVISIBLE.test(params.path)
      || (params.presentedToken !== undefined
        && !(typeof params.presentedToken === 'string'
          && params.presentedToken.length >= 16
          && params.presentedToken.length <= 512
          && !INVISIBLE.test(params.presentedToken)))
      || (params.workspaceId !== null && params.workspaceId !== undefined
        && !slug(params.workspaceId))) {
      return block(['identity authorize corrupt/weak-token/phone-id/unbounded — owner resolves a 1-char token, accepts phone userIds, parses 100k users and throws on getter/missing config']);
    }
    const cfg = parseIdentityConfig(env as never);
    const verdict = authorizeIdentity({
      cfg, method: params.method as string, path: params.path,
      presentedToken: params.presentedToken as string | undefined,
      workspaceId: (params.workspaceId as string | null | undefined) ?? null,
    });
    const value = { verdict };
    if (!verdict.allowed || !outGate(value, 10_000)) {
      return block(['identity denied — workspace access closed']);
    }
    return pass(value, ['identity gate only — approval gate still on']);
  }, 'identity authorize corrupt (throwing input) — denied');
}

// 2. opsHealth — version echo, 2999 ready, forged audit chain
// verifies, duplicate id echoes, getters throw.
export function strictHealthPayload(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const now = isRec(params) && params.now !== undefined
      ? params.now : new Date();
    if (!isRec(params) || !textGate(params.version, 64)
      || !numIn(params.uptimeSec, 0, 31_536_000)
      || !Number.isInteger(params.profileCount)
      || !numIn(params.profileCount, 0, 1_000_000)
      || !Number.isInteger(params.knowledgeCount)
      || !numIn(params.knowledgeCount, 0, 1_000_000)
      || typeof params.providerConfigured !== 'boolean'
      || typeof params.storageReady !== 'boolean'
      || !(now instanceof Date)
      || Math.abs(now.getTime() - Date.now()) > 5 * 60_000) {
      return block(['health payload corrupt/echo/forged-clock — owner echoes guarantee-phone versions and reads ready with checkedAt year 2999']);
    }
    const value = healthPayload({ ...params, now } as never);
    if (!outGate(value, 10_000)) return block(['health payload withheld']);
    return pass(value as unknown as Record<string, unknown>,
      ['health only — provider presence is not generation proof']);
  }, 'health payload corrupt (throwing input) — withheld');
}

export function strictAuditChain(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const events = isRec(params) ? params.events : undefined;
    const rowOk = (e: unknown): boolean => isRec(e) && slug(e.id, 120)
      && typeof e.timestamp === 'string'
      && Number.isFinite(Date.parse(e.timestamp))
      && Date.parse(e.timestamp) <= Date.now() + 5 * 60_000
      && Date.parse(e.timestamp) >= Date.parse('2020-01-01')
      && textGate(e.stage, 120) && textGate(e.action, 300)
      && textGate(e.why, 1000) && textGate(e.evidence, 1000)
      && (e.model === undefined || textGate(e.model, 120))
      && numIn(e.costUsd, 0, 10_000) && numIn(e.costInr, 0, 1_000_000)
      && typeof e.hash === 'string' && /^[0-9a-f]{64}$/.test(e.hash)
      && (e.prevHash === undefined || e.prevHash === ''
        || (typeof e.prevHash === 'string' && /^[0-9a-f]{64}$/.test(e.prevHash)));
    if (!isRec(params) || !Array.isArray(events)
      || events.length < 1 || events.length > 5000
      || events.some((e) => !rowOk(e))
      || new Set(events.map((e) => (e as Record<string, unknown>).id)).size
        !== events.length) {
      return block(['audit chain corrupt/future/guarantee/unbounded — owner verifies a year-2999 guarantee rights-cleared $1e12 event and echoes forged duplicate ids']);
    }
    const verdict = verifyAuditChain(events as never);
    const value = { verdict };
    if (!verdict.ok || !outGate(value, 10_000)) {
      return block(['audit chain unverified — unmeasured, not verified']);
    }
    return pass(value, ['chain verified for screened events only']);
  }, 'audit chain corrupt (throwing input) — unverified');
}

// 3. resourceGuards — formatMb injection ships, getters throw.
export function strictUploadCapacity(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    if (!isRec(params)
      || !numIn(params.sizeBytes, 1, 10 * 1024 ** 3)
      || !numIn(params.maxBytes, 1, 10 * 1024 ** 3)
      || (params.freeBytes !== undefined && params.freeBytes !== null
        && !numIn(params.freeBytes, 0, 100 * 1024 ** 4))
      || (params.headroomBytes !== undefined
        && !numIn(params.headroomBytes, 0, 1024 ** 4))
      // Caller formatter never trusted into user-facing errors.
      || params.formatMb !== undefined) {
      return block(['upload capacity corrupt/formatter-injection — owner ships caller formatMb guarantee-phone text in errors and throws on formatter/freeBytes getters']);
    }
    const verdict = checkUploadCapacity(params as never);
    const value = { verdict };
    if (!outGate(value, 10_000)) return block(['upload capacity withheld']);
    return pass(value, ['capacity only — licence/approval gates unchanged']);
  }, 'upload capacity corrupt (throwing input) — refused');
}

// 4. plainError — spelled phone ships verbatim.
export function strictPlainError(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    if (!isRec(params) || !textGate(params.fallback, 300)
      || typeof params.message !== 'string' || params.message.length > 2000) {
      return block(['plain error corrupt/unbounded — owner ships spelled-out phone numbers verbatim']);
    }
    const message = plainErrorMessage(new Error(params.message), params.fallback);
    const value = { message };
    if (!outGate(value, 10_000)) {
      return pass({ message: params.fallback },
        ['unsafe error withheld — fallback shown']);
    }
    return pass(value);
  }, 'plain error corrupt (throwing input) — fallback only');
}

// 5. setupChecks — guarantee/phone/placeholder keys read usable.
export function strictEnvUsable(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const v = isRec(params) ? params.value : undefined;
    if (!isRec(params) || typeof v !== 'string' || v.length > 512
      || INVISIBLE.test(v) || sensitiveHit77(v)
      || GUARANTEE.test(v) || CLEARANCE.test(v)
      || /[<>{}]/.test(v)
      || /^(demo|test|sample|example|fake|dummy)[-_]/i.test(v.trim())) {
      return block(['env value corrupt/placeholder/guarantee — owner counts guarantee-clearance text, Bengali phones, <your-key> and demo keys as usable; presence is never verification']);
    }
    const value = { usable: envValueUsable(v), verified: false };
    return pass(value, ['presence only — live test verifies, never Working on presence']);
  }, 'env value corrupt (throwing input) — not usable');
}

// 6. store spend — getter auditLog throws; future rows must
// stay unknown, never counted into caps as measured spend.
export function strictWorkspaceSpend(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const ws = isRec(params) ? params.ws : null;
    const log = isRec(ws) ? ws.auditLog : undefined;
    if (!isRec(params) || !isRec(ws) || !Array.isArray(log)
      || log.length > 5000
      || log.some((e) => !isRec(e)
        || typeof e.timestamp !== 'string'
        || !Number.isFinite(Date.parse(e.timestamp))
        || !numIn(e.costUsd, 0, 10_000))) {
      return block(['workspace spend corrupt/unbounded — owner throws on getter auditLog; corrupt spend is unmeasured and caps must block']);
    }
    const summary = computeWorkspaceSpendSummary(ws as never);
    const value = { summary };
    if (![summary.todayUsd, summary.monthUsd, summary.totalUsd]
      .every((v) => Number.isFinite(v) && v >= 0)
      || !outGate(value, 10_000)) {
      return block(['workspace spend unmeasured — caps must block']);
    }
    return pass(value, ['spend summary only — shared ledger decides live caps']);
  }, 'workspace spend corrupt (throwing input) — unmeasured, caps block');
}

export const BATCH77_OWNER_FIXES: string[] = [
  '1. workspaceIdentity: identity tokens need minimum entropy — today a 1-char token resolves to its user, a Bengali-digit phone is a valid userId/workspace id, 100k configured users parse unbounded, and parseIdentityConfig/resolveIdentity/roleFor/authorizeIdentity throw on getter env or missing cfg instead of failing closed; slug-validate ids, bound config size, wrap getters.',
  '2. opsHealth: healthPayload must screen version (guarantee+Bengali-phone echoes today) and reject forged clocks (ready with checkedAt 2999); verifyAuditChain must reject future timestamps, guarantee/clearance stage/action/why, and absurd costs (a 2999 rights-cleared $1e12 event verifies today), never echo forged duplicate ids in reasons, bound chain length, and fail closed on getters.',
  '3. resourceGuards: checkUploadCapacity must not ship caller formatMb output in user errors (guarantee-phone injection today) and must fail closed when formatMb/freeBytes getters throw instead of propagating.',
  '4. plainError: spelled-out phone numbers ship verbatim today — fold spelled digit runs (and leet guarantee) in plainErrorSensitiveHit like digit scripts already fold.',
  '5. setupChecks: envValueUsable counts guarantee-clearance prose, Bengali-digit phones, <your-key> and demo-key-123456 as usable keys — screen sensitive/guarantee/placeholder shapes; presence must never read verified.',
  '6. store: computeWorkspaceDaySpendUsd/computeWorkspaceSpendSummary throw on getter auditLog — fail closed as unmeasured so caps block; bound auditLog scan.',
];

export type Batch77QuotaLane = 'critique' | 'stt';
export interface Batch77QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch77QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch77QuotaLane[], licenceNote: string): Batch77QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH77_HUNT_QUALITY_SPECS: Batch77QualitySpec[] = [
  spec('kelp-forest-light-shaft-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned underwater footage; any stock licence verbatim, never cleared'),
  spec('glacier-moulin-drop-reveal', 'retention/originality',
    ['stt', 'critique'], 'creator-owned glacier footage; any stock licence verbatim, never cleared'),
  spec('firefly-meadow-pulse-reveal', 'hook/saveability',
    ['critique'], 'creator-owned meadow footage; any stock licence verbatim, never cleared'),
  spec('basalt-column-organ-reveal', 'creator material/retention',
    ['critique'], 'creator-owned coast footage; any stock licence verbatim, never cleared'),
];
