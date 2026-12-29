// Batch 76 hunt (part C) — fresh problem hunt of high-risk
// modules NOT in the concurrent batch76 part-A owner set
// (exportManifest/licenceRules/agencyApprovalToken/
// creatorReviewGate/quotaBudget/inboxTriage untouched here).
// Probes in-memory only, fake numbers; no ledger/store/data,
// no provider/network. Guards only: owners NOT edited;
// BATCH76_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch76Hunt.test.ts):
// deliveryAuth serves an agency file as unlinked personal
// media (private cache) when a duplicate uploadReel id masks
// the linked reel, serves on the first of duplicate client
// ids even when the second is revoked, and a past clock
// revives an expired authorization; getters throw, 100k-clip
// workspaces scan unbounded. costLedger backdates a $9,999
// entry to 2020 so today/month read $0, stores guarantee-
// phone stage/jobId/techniqueIds verbatim, 1000 dust costs
// round to $0 with unknownCostEvents 0, a 2999 spend clock
// reads today/month $0, isCostLedger accepts 1e15 totals/
// buckets and a 100k-char stage, seed stamps year-2999
// seededAt, sanitizeProvenance throws on getters. apiAuth
// allows non-loopback no-token access when desktopMode is
// true even with requireToken set, apiTokenBootMessage
// echoes an unbounded guarantee-phone bind host, and both
// apiAuth/apiGuard throw on getter inputs. rateLimit resets
// a spent window when the clock rolls back, rotating client
// keys are all allowed with an unbounded window map, and a
// getter rule throws in the constructor. agencyAuditExport
// ships Bengali-digit phones and leet 'guar4nteed' cells,
// a year-2999 row/filename is not degraded, and 100k rows
// export a 4.4M-char CSV not degraded. postingPackage ships
// a guarantee-clearance stake/payoff in the caption with
// inventedClaim:false framing, accepts leet trend tags
// v1ral/vir4l and #guaranteedreturns from vocabulary,
// echoes an unbounded guarantee niche in notes, and throws
// on getters. Residual (licenceRules, part-A owned, not
// edited/asserted here): uploadLicenceAckPlan needs no ack
// for 'CC-BY, do not use' / watermarked / territory-only /
// expired / profit-banned notes — guard screens them itself.
import { checkApiToken, apiTokenBootMessage, isLoopbackHost }
  from '../../server/apiAuth';
import { checkApiRequest } from '../../server/apiGuard';
import { deliveryGate } from '../../server/deliveryAuth';
import {
  isCostLedger, ledgerSpend, recordCost,
} from '../../server/costLedger';
import { RateLimiter, RATE_LIMIT_RULES } from '../../server/rateLimit';
import { agencyAuditCsv } from '../../server/agencyAuditExport';
import { buildPostingPackage } from './postingPackage';
import {
  uploadLicenceAckPlan, resolveUploadLicenceAck,
} from './uploadLicenceAck';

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
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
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
export function sensitiveHit76(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit76(v) && !INJECTION.test(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const optText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || textGate(v, max);
const guarded = <T>(fn: () => StrictResult<T>, why: string): StrictResult<T> => {
  try { return fn(); } catch { return block([why]); }
};
const outGate = (v: unknown, max: number): boolean => {
  let text: string | undefined;
  try { text = JSON.stringify(v); } catch { return false; }
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = foldDigits(text).replace(/\d+\.\d+/g, '0')
    .replace(/\d{4}-\d{2}-\d{2}/g, '0')
    .replace(/[0-9a-f]{32,}/gi, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !SPELLED.test(text) && !INJECTION.test(text)
    && !GUARANTEE.test(text) && !CLEARANCE.test(text)
    && !/\b(NaN|Infinity)\b/.test(text);
};
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const numIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const slug = (v: unknown, max = 80): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
  && v.replace(/\D/g, '').length < 9;
const nearNow = (ms: number, skewMs = 5 * 60_000): boolean =>
  Number.isFinite(ms) && Math.abs(ms - Date.now()) <= skewMs;
const LICENCE_EXTRA = /\b(do not use|use prohibited|usage prohibited|not for use|profit(?:-making)? use (?:banned|prohibited)|not for profit|watermarked|preview only|sample only|comp only|takedown|dmca|rights holder objected|n0n[-\s]?c0mmercial|paywall only|internal review|one[-\s]time use|single use only|fee required|commercial use for a fee|expires? (?:soon|\d{4})|valid (?:till|until) \d{4}|classroom screening|sublicen[cs]e not allowed)\b|\b[A-Z][a-z]+ only\b/;
const licenceOk = (v: unknown): v is string =>
  textGate(v, 300) && !LICENCE_EXTRA.test(v);
const uniqueIds = (rows: unknown[]): boolean => {
  const ids = rows.map((r) => (isRec(r) ? r.id : undefined));
  return ids.every((id) => slug(id, 120))
    && new Set(ids).size === ids.length;
};

// 1. deliveryAuth — duplicate reel/client ids mask linkage/
// revocation; past clock revives expired authorization.
export function strictDeliveryServe(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const ws = isRec(params) ? params.ws : null;
    const now = isRec(params) && params.now !== undefined
      ? params.now : new Date();
    const clips = isRec(ws) ? ws.agencyClipDrafts : undefined;
    const clients = isRec(ws) ? ws.agencyClients : undefined;
    const reels = isRec(ws) ? ws.uploadReels : undefined;
    const authOk = (c: unknown): boolean => {
      if (!isRec(c) || !textGate(c.name, 120)
        || !isRec(c.authorization)) return false;
      const a = c.authorization;
      const exp = typeof a.expiresAt === 'string'
        ? Date.parse(a.expiresAt) : NaN;
      const att = typeof a.attestedAt === 'string'
        ? Date.parse(a.attestedAt) : NaN;
      return textGate(a.authorisedBy, 120)
        && Array.isArray(a.platforms) && a.platforms.length >= 1
        && a.platforms.length <= 4
        && a.platforms.every((p) => ['youtube', 'instagram', 'upload']
          .includes(p as string))
        && Number.isFinite(exp) && exp <= Date.now() + 5 * 366 * 86400_000
        && Number.isFinite(att) && att <= Date.now() + 5 * 60_000
        && (a.revokedAt === undefined
          || (typeof a.revokedAt === 'string'
            && Number.isFinite(Date.parse(a.revokedAt))));
    };
    if (!isRec(params) || !isRec(ws)
      || typeof params.filename !== 'string'
      || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.[a-z0-9]{2,5}$/.test(params.filename)
      || sensitiveHit76(params.filename)
      // Real clock only: a past clock revives expired auth.
      || !(now instanceof Date) || !nearNow(now.getTime())
      || !Array.isArray(clips) || clips.length > 200 || !uniqueIds(clips)
      || clips.some((c) => !isRec(c) || !slug(c.clientId, 120)
        || !['approved', 'pending_client_approval',
          'pending_internal_approval', 'rejected_by_creator',
          'posted_manually', 'blocked_failed_critique', 'draft']
          .includes(c.status as string)
        || !['youtube', 'instagram', 'upload'].includes(c.platform as string)
        || (c.uploadReelId !== undefined && !slug(c.uploadReelId, 120))
        || !optText(c.outputFilename, 160) || !optText(c.mediaUrl, 300)
        || !optText(c.audioUrl, 300))
      || !Array.isArray(clients) || clients.length > 200
      || !uniqueIds(clients) || clients.some((c) => !authOk(c))
      || !Array.isArray(reels) || reels.length > 200 || !uniqueIds(reels)
      || reels.some((r) => !isRec(r)
        || (r.clip !== undefined && (!isRec(r.clip)
          || !optText(r.clip.outputFilename, 160)
          || !optText(r.clip.mediaUrl, 300)
          || !optText(r.clip.audioUrl, 300))))
      || (ws.materials !== undefined
        && (!Array.isArray(ws.materials) || ws.materials.length > 200))
      || (ws.reelRuns !== undefined
        && (!Array.isArray(ws.reelRuns) || ws.reelRuns.length > 200))) {
      return block(['delivery serve corrupt/duplicate-id/forged-clock/unbounded — owner serves agency file as unlinked personal media when a duplicate reel id masks linkage, serves past a revoked duplicate client, and a past clock revives expired authorization']);
    }
    const verdict = deliveryGate(ws as never, params.filename, now);
    const value = { verdict, approvalGate: 'human_approval_required' };
    if (!verdict.ok || !outGate(value, 10_000)) {
      return block(['delivery withheld — authorization/approval gate blocked, file not served']);
    }
    return pass(value, ['delivery gate only — approval still human, nothing published']);
  }, 'delivery serve corrupt (throwing input) — file not served');
}

// 2. costLedger — backdating evades caps, PII stored, dust
// vanishes, forged spend clock reads $0 windows.
export function strictCostRecord(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const ledger = isRec(params) ? params.ledger : null;
    const entry = isRec(params) ? params.entry : null;
    const atMs = isRec(entry) && entry.at !== undefined
      ? (typeof entry.at === 'string' ? Date.parse(entry.at) : NaN)
      : Date.now();
    const bucketOk = (b: unknown, maxKeys: number): boolean =>
      isRec(b) && Object.keys(b).length <= maxKeys
      && Object.values(b).every((v) => numIn(v, 0, 1_000_000));
    if (!isRec(params) || !isRec(ledger) || !isRec(entry)
      || !isCostLedger(ledger)
      || !numIn(ledger.totalUsd, 0, 1_000_000)
      || !intIn(ledger.unknownCostEvents, 0, 1_000_000)
      || !bucketOk(ledger.byDayUsd, 400)
      || !bucketOk(ledger.byMonthUsd, 120)
      || !Array.isArray(ledger.recentEntries)
      || ledger.recentEntries.some((e) => !isRec(e)
        || !textGate(e.stage, 120) || !numIn(e.costUsd, 0, 10_000)
        || typeof e.at !== 'string'
        || !(Date.parse(e.at) <= Date.now() + 5 * 60_000))
      || (ledger.seededAt !== undefined
        && !(typeof ledger.seededAt === 'string'
          && Date.parse(ledger.seededAt) <= Date.now() + 5 * 60_000))
      // Live spend is recorded near now: backdating to a past
      // month must not evade today/month caps.
      || !Number.isFinite(atMs)
      || atMs < Date.now() - 7 * 86400_000
      || atMs > Date.now() + 5 * 60_000
      || !slug(entry.stage, 60)
      // Dust below round6 resolution must be unknown, not $0.
      || !(numIn(entry.costUsd, 0.000001, 100)
        || (entry.costUsd === 0 && entry.costUnknown === true))
      || (entry.costUnknown !== undefined
        && typeof entry.costUnknown !== 'boolean')
      || (entry.jobId !== undefined && !slug(entry.jobId, 80))
      || (entry.runId !== undefined && !slug(entry.runId, 80))
      || (entry.techniqueIds !== undefined
        && (!Array.isArray(entry.techniqueIds)
          || entry.techniqueIds.length > 32
          || entry.techniqueIds.some((t) => !slug(t, 80))))
      || !optText(entry.editPlanVersion, 80)
      || !optText(entry.recipeId, 80)
      || !optText(entry.recipeVersion, 80)) {
      return block(['cost record corrupt/backdated/echo/dust/unbounded — owner backdates spend out of today/month caps, stores guarantee-phone provenance verbatim, rounds dust to $0 unknown-free and accepts 1e15 ledgers']);
    }
    // In-memory clone only: caller's ledger is never mutated
    // and no real ledger/store is touched by this guard.
    const clone = JSON.parse(JSON.stringify(ledger)) as never;
    const recorded = recordCost(clone, {
      ...entry, at: new Date(atMs).toISOString(),
    } as never);
    const spend = ledgerSpend(recorded, new Date().toISOString());
    const value = { ledger: recorded, spend, ledgerTouched: false };
    if (![spend.todayUsd, spend.monthUsd, spend.totalUsd]
      .every((v) => Number.isFinite(v)) || !outGate(value, 100_000)) {
      return block(['cost record withheld — spend unmeasured, caps must block']);
    }
    return pass(value, ['in-memory clone only — shared ledger decides live caps']);
  }, 'cost record corrupt (throwing input) — denied, ledger untouched');
}

// 3. apiAuth + apiGuard — desktop flag bypasses non-loopback
// token gate even when requireToken; boot echo; getters throw.
const METHODS = ['GET', 'HEAD', 'OPTIONS', 'POST', 'PUT', 'PATCH', 'DELETE'];
export function strictApiAccess(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const input = isRec(params) ? params.input : null;
    if (!isRec(params) || !isRec(input)
      || typeof input.bindHost !== 'string'
      || !/^[A-Za-z0-9.:[\]-]{1,255}$/.test(input.bindHost)
      || typeof input.desktopMode !== 'boolean'
      || (input.requireToken !== undefined
        && typeof input.requireToken !== 'boolean')
      || (input.allowUnauthenticated !== undefined
        && typeof input.allowUnauthenticated !== 'boolean')
      || !METHODS.includes(input.method as string)
      || typeof input.path !== 'string' || input.path.length > 2048
      || !/^\/[A-Za-z0-9/_.-]*$/.test(input.path)
      || input.path.includes('..')
      || (input.apiToken !== undefined
        && !(typeof input.apiToken === 'string'
          && input.apiToken.length >= 16 && input.apiToken.length <= 512
          && !INVISIBLE.test(input.apiToken)))
      || (input.authorization !== undefined
        && !(typeof input.authorization === 'string'
          && input.authorization.length <= 600
          && !INVISIBLE.test(input.authorization)))
      || (input.headerToken !== undefined
        && !(typeof input.headerToken === 'string'
          && input.headerToken.length <= 512
          && !INVISIBLE.test(input.headerToken)))
      || !optText(params.origin, 300) || !optText(params.host, 255)
      || (params.secFetchSite !== undefined && params.secFetchSite !== null
        && !['same-origin', 'same-site', 'none', 'cross-site']
          .includes(params.secFetchSite as string))
      // Desktop mode never opens a non-loopback bind: token
      // required there whatever the desktop/allow flags say.
      || (!isLoopbackHost(input.bindHost)
        && input.path.startsWith('/api')
        && !(input.method === 'GET' && input.path === '/api/health/live')
        && typeof input.apiToken !== 'string')) {
      return block(['api access corrupt/desktop-bypass/echo/unbounded — owner allows non-loopback no-token access under desktopMode even with requireToken, echoes unbounded bind hosts in boot messages and throws on getters']);
    }
    const token = checkApiToken({
      ...input,
      // Neutralise the owner desktop bypass off-loopback.
      desktopMode: isLoopbackHost(input.bindHost)
        ? input.desktopMode : false,
      allowUnauthenticated: false,
    } as never);
    const csrf = checkApiRequest({
      method: input.method, path: input.path,
      origin: params.origin ?? null, host: params.host ?? null,
      secFetchSite: params.secFetchSite ?? null,
    } as never);
    const value = {
      token, csrf,
      bootMessage: token.allowed ? null
        : apiTokenBootMessage(token, input.bindHost),
    };
    if (!token.allowed || !csrf.allowed || !outGate(value, 10_000)) {
      return block(['api access denied — token/CSRF gate closed']);
    }
    return pass(value, ['access gate only — approval gate still on for mutations']);
  }, 'api access corrupt (throwing input) — closed');
}

// 4. rateLimit — clock rollback resets windows, rotating
// keys unbounded, getter rules throw.
export function strictRateCheck(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const checks = isRec(params) ? params.checks : undefined;
    const rules = isRec(params) && params.rules !== undefined
      ? params.rules : RATE_LIMIT_RULES;
    if (!isRec(params)
      || !Array.isArray(rules) || rules.length < 1 || rules.length > 16
      || rules.some((r) => !isRec(r) || !slug(r.bucket, 64)
        || !intIn(r.limit, 1, 1000)
        || !intIn(r.windowMs, 1000, 3_600_000)
        || typeof r.match !== 'function')
      || new Set(rules.map((r) => (r as Record<string, unknown>).bucket)).size
        !== rules.length
      || !Array.isArray(checks) || checks.length < 1 || checks.length > 100
      || checks.some((c) => !isRec(c)
        || !METHODS.includes(c.method as string)
        || typeof c.path !== 'string' || c.path.length > 512
        || !/^\/[A-Za-z0-9/_.-]*$/.test(c.path)
        || !slug(c.clientKey, 64))
      || new Set(checks.map(
        (c) => (c as Record<string, unknown>).clientKey)).size > 20) {
      return block(['rate check corrupt/rotating-key/unbounded — owner resets spent windows on clock rollback, allows unlimited rotating client keys with an unbounded map and throws on getter rules']);
    }
    // Fresh in-memory limiter on the real clock only.
    const limiter = new RateLimiter(rules as never);
    const results = checks.map((c) => {
      const r = c as Record<string, string>;
      return limiter.check(r.method, r.path, r.clientKey);
    });
    const value = { results, limited: results.some((r) => r !== null) };
    if (!outGate(value, 10_000)) {
      return block(['rate check withheld — treat as limited']);
    }
    return pass(value, ['in-memory limiter only — live limiter decides']);
  }, 'rate check corrupt (throwing input) — treated as limited');
}

// 5. agencyAuditExport — non-ASCII-digit phones and leet
// guarantees ship, future rows/filenames not degraded, 100k
// rows export megabytes not degraded.
export function strictAuditCsvExport(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const ws = isRec(params) ? params.workspace : null;
    const log = isRec(ws) ? ws.auditLog : undefined;
    const nowIso = isRec(params) && params.nowIso !== undefined
      ? params.nowIso : new Date().toISOString();
    const rowOk = (e: unknown): boolean => isRec(e)
      && typeof e.timestamp === 'string'
      && Number.isFinite(Date.parse(e.timestamp))
      && Date.parse(e.timestamp) <= Date.now() + 5 * 60_000
      && Date.parse(e.timestamp) >= Date.parse('2020-01-01')
      && textGate(e.stage, 120) && textGate(e.action, 300)
      && optText(e.why, 1000) && optText(e.evidence, 1000)
      && optText(e.model, 120)
      && numIn(e.costUsd, 0, 10_000) && numIn(e.costInr, 0, 1_000_000)
      && (e.prevHash === undefined || e.prevHash === ''
        || (typeof e.prevHash === 'string'
          && /^[0-9a-f]{16,64}$/.test(e.prevHash)))
      && (e.hash === undefined || e.hash === ''
        || (typeof e.hash === 'string'
          && /^[0-9a-f]{16,64}$/.test(e.hash)));
    if (!isRec(params) || !isRec(ws) || !slug(ws.id, 120)
      || typeof nowIso !== 'string' || !nearNow(Date.parse(nowIso))
      || !Array.isArray(log) || log.length > 1000
      || log.some((e) => !rowOk(e))) {
      return block(['audit csv corrupt/forged-phone/future/unbounded — owner ships Bengali-digit phones and leet guarantees, future-dated rows and filenames read not-degraded, and 100k rows export megabytes']);
    }
    const result = agencyAuditCsv(ws as never, nowIso);
    const value = { ...result };
    if (result.degraded || !outGate(value, 500_000)) {
      return block(['audit csv withheld — degraded/sensitive export not shipped']);
    }
    return pass(value, ['audit export only — licence/approval evidence unchanged']);
  }, 'audit csv corrupt (throwing input) — export withheld');
}

// 6. postingPackage — guarantee stake/payoff ships in the
// caption, leet trend/guarantee tags accepted, niche echoes.
const leetFold = (t: string): string => t.toLowerCase()
  .replace(/1/g, 'i').replace(/4/g, 'a').replace(/0/g, 'o')
  .replace(/3/g, 'e').replace(/5/g, 's');
const tagOk = (t: unknown): boolean => typeof t === 'string'
  && /^[A-Za-z0-9_]{1,50}$/.test(t) && !sensitiveHit76(t)
  && !/^(viral|fyp|foryou|foryoupage|trending|trend|viralvideo|explorepage|reelsviral|goviral|blowup|algorithm)/.test(leetFold(t))
  && !GUARANTEE.test(leetFold(t)) && !CLEARANCE.test(leetFold(t));
export function strictPostingDraft(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const input = isRec(params) ? params.input : null;
    const options = isRec(params) && params.options !== undefined
      ? params.options : {};
    if (!isRec(params) || !isRec(input) || !isRec(options)
      || !textGate(input.stakeText, 280)
      || !optText(input.mythText, 280) || !optText(input.payoffText, 280)
      || !textGate(input.niche, 60)
      || !optText(input.topic, 120)
      || !Array.isArray(input.nicheHashtags)
      || input.nicheHashtags.length > 30
      || input.nicheHashtags.some((t) => !tagOk(t))
      || (input.attestMythPayoffSupplied !== undefined
        && typeof input.attestMythPayoffSupplied !== 'boolean')
      || (options.proposedHashtags !== undefined
        && (!Array.isArray(options.proposedHashtags)
          || options.proposedHashtags.length > 30
          || options.proposedHashtags.some((t) => !tagOk(t))))
      || (options.frameTimesSec !== undefined
        && (!Array.isArray(options.frameTimesSec)
          || options.frameTimesSec.length > 3
          || options.frameTimesSec.some((v) => !numIn(v, 0, 600))))
      || (options.attestMythPayoffSupplied !== undefined
        && typeof options.attestMythPayoffSupplied !== 'boolean')) {
      return block(['posting draft corrupt/guarantee-stake/leet-tag/echo/unbounded — owner ships guarantee-clearance stake and payoff in the caption, accepts v1ral/vir4l/guaranteedreturns tags and echoes an unbounded niche']);
    }
    const pkg = buildPostingPackage(input as never, options as never);
    const value = { pkg, approvalGate: 'human_approval_required' };
    if (pkg.status !== 'pending_creator_approval'
      || pkg.autoPublishEnabled !== false || !pkg.captionDraft
      || !outGate(value, 50_000)) {
      return block(['posting draft withheld — creator approves personally, nothing posted']);
    }
    return pass(value, ['draft package only — human approval required, nothing published']);
  }, 'posting draft corrupt (throwing input) — withheld, nothing posted');
}

// 7. uploadLicenceAck — residual licenceRules prose (part-A
// owned) needs no ack in the owner; guard screens it itself.
// Ack never clears rights; licence verbatim.
export function strictUploadLicenceAck(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    if (!isRec(params)
      || (params.mode !== 'agency' && params.mode !== 'personal')
      || !licenceOk(params.licenceNote)
      || (params.typed !== undefined && params.typed !== null
        && !(typeof params.typed === 'string'
          && params.typed.length <= 120 && !INVISIBLE.test(params.typed)))) {
      return block(['upload licence ack corrupt/restrictive-prose/unbounded — restrictive licence prose beside a permissive token must prompt/block agency, never proceed unacknowledged; licence verbatim, never cleared']);
    }
    const plan = uploadLicenceAckPlan(params.mode, params.licenceNote);
    const resolved = resolveUploadLicenceAck(
      plan, (params.typed as string | null | undefined) ?? null);
    const value = {
      licenceNote: params.licenceNote, // verbatim, never cleared
      plan, resolved, approvalGate: 'human_approval_required',
    };
    if (!resolved.proceed || !outGate(value, 20_000)) {
      return block(['upload licence ack withheld — approval blocked until exact typed ack; rights not cleared']);
    }
    return pass(value, ['ack records risk acceptance only — licence verbatim, never cleared']);
  }, 'upload licence ack corrupt (throwing input) — approval withheld');
}

export const BATCH76_OWNER_FIXES: string[] = [
  '1. deliveryAuth: duplicate ids must block as ambiguous — today a duplicate uploadReel id masks the agency linkage and the file serves as unlinked personal media with private cache, duplicate client ids serve on the first record past a revoked second, a past delivery clock revives an expired authorization, workspace getters throw and 100k-clip workspaces scan unbounded; bound arrays, require real-clock now, fail closed on getters.',
  '2. costLedger: live entries must not backdate out of the caps — today a $9,999 entry dated 2020 reads today/month $0, guarantee-phone stage/jobId/techniqueIds are stored verbatim, dust costs round to $0 with no unknown flag, a 2999 ledgerSpend clock reads $0 windows, isCostLedger accepts 1e15 totals/buckets/future entries, seed stamps a 2999 seededAt, and sanitizeProvenance throws on getters.',
  '3. apiAuth/apiGuard: desktopMode must not open a non-loopback bind — today checkApiToken allows non-loopback no-token access under desktopMode even with requireToken set; apiTokenBootMessage echoes an unbounded guarantee-phone bind host into logs, and both gates throw on getter inputs instead of failing closed.',
  '4. rateLimit: clock rollback must not reset a spent window (today it mints a fresh allowance), rotating client keys need a bounded window map with eviction (today unlimited keys are all allowed and retained, phone-shaped keys included), and getter rules must fail closed in the constructor instead of throwing.',
  '5. agencyAuditExport (+agencyClients csvCell): fold all Unicode digit scripts and leet in the sensitive-cell screen — today Bengali-digit phones and guar4nteed cells ship verbatim, year-2999 rows and export filenames read not-degraded, and 100k rows export a 4.4M-char CSV not degraded; cap rows/cells for export and degrade future timestamps.',
  '6. postingPackage: guarantee/clearance stake, myth and payoff text must be withheld like sensitive text — today they ship in hooks/caption under inventedClaim:false framing; leet trend tags (v1ral, vir4l) and guarantee tags from supplied vocabulary must reject, stake/niche/hashtag inputs need length bounds (niche echoes unbounded in notes), and getters must fail closed.',
  '7. uploadLicenceAck (residual, licenceRules owned by batch76 part A): restrictive prose beside a permissive token — do-not-use, watermarked-preview, territory-only, expired-dated, profit-banned — currently needs no acknowledgement and proceeds in agency mode; the ack plan must prompt/block on that prose itself until the licence read catches it, licence verbatim, ack never clearing rights.',
];

export type Batch76QuotaLane = 'critique' | 'stt';
export interface Batch76QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch76QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch76QuotaLane[], licenceNote: string): Batch76QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH76_HUNT_QUALITY_SPECS: Batch76QualitySpec[] = [
  spec('desert-rain-lily-bloom-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned desert footage; any stock licence verbatim, never cleared'),
  spec('coral-spawn-night-reveal', 'retention/originality',
    ['stt', 'critique'], 'creator-owned reef footage; any stock licence verbatim, never cleared'),
  spec('peat-bog-sundew-close-reveal', 'hook/saveability',
    ['critique'], 'creator-owned bog footage; any stock licence verbatim, never cleared'),
  spec('mycelium-network-glow-reveal', 'creator material/retention',
    ['critique'], 'creator-owned forest-floor footage; any stock licence verbatim, never cleared'),
];
