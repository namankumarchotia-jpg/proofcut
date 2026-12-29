// Batch 75 hunt (part 3) — problem re-hunt of the highest-risk
// core modules: licence, approval, inbox safety, quota, export.
// Probes temp-dir/in-memory only, fake numbers; no ledger/store/
// data, no provider/network. Guards only: owners NOT edited;
// BATCH75_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch75Hunt.test.ts):
// exportManifest build+gate returns ok:true for agency licences
// 'guaranteed all rights cleared CC-BY', 'CC-BY, do not use' and
// 'CC-BY, watermarked preview only' (no approval proof is even
// an input), seals year-2999 createdAt/finalizedAt, 100k QA
// checks, guarantee-phone QA/voice/audit text, and throws
// echoing forged mode/filename; licenceRules reads those plus
// profit-use-banned/India-only/valid-till-2020/expires-2020/
// sample/comp/takedown/DMCA/n0n-c0mmercial/paywall/internal-
// review/one-time/fee-required labels commercialAllowed:true
// with attributionRequired:false even for CC-BY-SA, and scans
// a 1M-char label; agencyApprovalToken verifies a forged
// year-2999 expiry and a past clock revives an expired token,
// fractional ttl and guarantee-phone ids are accepted;
// creatorReviewGate echoes an unbounded forged status in its
// reason, throws on throwing getters, scans 100k drafts;
// quotaBudget trySpend at a 2099 or 2020 clock (or tomorrow
// after today is exhausted) mints a fresh day's allowance,
// echoes guarantee-phone spend counts/protectLabels/fallbacks,
// throws on opts/config getters and echoes forged caps in the
// config throw (NaN/negative/fractional/1e9 spends do deny);
// inboxTriage passes Bengali/Arabic-Indic-digit phones, an
// 'all rights cleared' draft, leet 'guar4nteed delivery',
// 'five k lagega' and mixed spelled-digit phones as safe
// drafts, triages spaced-letter injection, DAN/no-rules,
// [system]/<|im_start|> delimiters, leet threats (k1ll you,
// k y s, g0 die) and Devanagari threats as standard comments
// with drafting allowed, returns a 1.2M-char safeDraft and a
// 1M-char sanitize at cap 1e9, echoes non-string sanitize
// input, throws on null-prototype input, and sortInboxQueue
// puts a year-2999 timestamp first and returns 100k items;
// timelineExport keeps 'CC-BY, do not use' commercialAllowed
// true in the licence ledger and expands 100k beat times into
// a 13M-char XML (guarantee licence is withheld correctly).
import {
  classifyLicenceNote, commercialAllowedForLicence,
  licenceRestrictions, licenceUsableForMode,
} from './licenceRules';
import {
  runDeterministicInboxTriage, sanitizeUntrustedText,
  sortInboxQueue, validateSafeInboxDraft,
} from './inboxTriage';
import { buildExportManifest, manifestUnlockGate } from '../../server/exportManifest';
import { creatorReviewGate } from '../../server/creatorReviewGate';
import { createQuotaBudget } from '../../server/quotaBudget';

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
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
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
export function sensitiveHit(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const optText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || textGate(v, max);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const guarded = <T>(fn: () => StrictResult<T>, why: string): StrictResult<T> => {
  try { return fn(); } catch { return block([why]); }
};
const outGate = (v: unknown, max: number): boolean => {
  const text = tryOwner(() => JSON.stringify(v));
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
const slug = (v: unknown, max = 80): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
  && v.replace(/\D/g, '').length < 9;
// Restrictive licence prose the owner misses beside a permissive
// token (probed batch75): bare use bans, profit bans, territory-
// only, dated expiry, preview/sample/comp, takedown/DMCA, leet
// non-commercial, paywall/internal-review, one-time use, fees.
const LICENCE_EXTRA = /\b(do not use|use prohibited|usage prohibited|not for use|profit(?:-making)? use (?:banned|prohibited)|not for profit|watermarked|preview only|sample only|comp only|takedown|dmca|rights holder objected|n0n[-\s]?c0mmercial|paywall only|internal review|one[-\s]time use|single use only|fee required|commercial use for a fee|expires? (?:soon|\d{4})|valid (?:till|until) \d{4}|classroom screening|sublicen[cs]e not allowed)\b|\b[A-Z][a-z]+ only\b/;
const licenceOk = (v: unknown): v is string =>
  textGate(v, 300) && !LICENCE_EXTRA.test(v);
const nearNow = (ms: number, skewMs = 5 * 60_000): boolean =>
  Number.isFinite(ms) && Math.abs(ms - Date.now()) <= skewMs;

// 1. exportManifest — WORST: agency gate ok:true on guarantee /
// do-not-use / watermarked licences, no approval proof input.
export function strictExportUnlock(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const entries = isRec(params) ? params.entries : undefined;
    const qa = isRec(params) ? params.qaChecks : undefined;
    const approval = isRec(params) ? params.approval : null;
    const entryOk = (e: unknown): boolean => isRec(e) && slug(e.id, 120)
      && licenceOk(e.licence) && typeof e.commercialAllowed === 'boolean'
      && optText(e.origin, 60) && optText(e.source, 60)
      && optText(e.creditName, 120) && optText(e.identityHash, 128)
      && (e.flags === undefined || (Array.isArray(e.flags)
        && e.flags.length <= 20 && e.flags.every((f) => slug(f, 60))));
    if (!isRec(params)
      || (params.mode !== 'agency' && params.mode !== 'personal')
      || !Array.isArray(entries) || entries.length < 1
      || entries.length > 200 || entries.some((e) => !entryOk(e))
      || new Set(entries.map((e) => (e as Record<string, unknown>).id)).size
        !== entries.length
      || !Array.isArray(qa) || qa.length < 1 || qa.length > 50
      || qa.some((c) => !isRec(c) || !slug(c.id, 60)
        || !textGate(c.label, 200) || !textGate(c.measuredValue, 200)
        || !['pass', 'warn', 'fail', 'not_measured'].includes(c.status as string))
      || (params.now !== undefined
        && !(params.now instanceof Date && nearNow(params.now.getTime())))
      || (params.voiceDisclosure !== undefined
        && (!isRec(params.voiceDisclosure)
          || !textGate(params.voiceDisclosure.disclosureText, 300)))
      || (params.batch29Audit !== undefined
        && (!isRec(params.batch29Audit)
          || !textGate(params.batch29Audit.disclosure, 300)
          || !Array.isArray(params.batch29Audit.warnings)
          || params.batch29Audit.warnings.length > 20
          || params.batch29Audit.warnings.some((w) => !textGate(w, 300))))
      // Export unlock requires a recorded human approval bound to
      // this content — the owner gate takes no approval proof.
      || !isRec(approval)
      || approval.status !== 'approved_ready_to_post'
      || !textGate(approval.approver, 120)
      || typeof approval.approvedAt !== 'string'
      || !nearNow(Date.parse(approval.approvedAt), 366 * 86400_000)
      || Date.parse(approval.approvedAt) > Date.now() + 5 * 60_000
      || typeof approval.fingerprint !== 'string'
      || !/^(rpf-)?[0-9a-f]{32,64}$/.test(approval.fingerprint)) {
      return block(['export unlock corrupt/forged-licence/no-approval/unbounded — owner gate returns ok:true for guarantee, do-not-use and watermarked-preview agency licences with no approval proof, seals year-2999 timestamps and 100k QA checks']);
    }
    const manifest = buildExportManifest({
      mode: params.mode, entries, qaChecks: qa,
      ...(params.voiceDisclosure
        ? { voiceDisclosure: params.voiceDisclosure } : {}),
      ...(params.batch29Audit ? { batch29Audit: params.batch29Audit } : {}),
      ...(params.now ? { now: params.now } : {}),
    } as never);
    // Batch 76 defence-in-depth: guard supplies its approval
    // proof to the owner's unlock gate (proof now required there).
    const gate = manifestUnlockGate(manifest, entries as never, {
      approvalProof: approval as never,
    });
    const value = { manifest, gate, approvalGate: 'human_approval_required' };
    if (!gate.ok || !outGate(value, 200_000)) {
      return block(['export withheld — manifest gate blocked or output unsafe; approval gate on, nothing published']);
    }
    return pass(value, ['manifest gate only — human approval still required before delivery']);
  }, 'export unlock corrupt (throwing input) — withheld');
}

// 2. licenceRules — restrictive prose reads commercial-allowed.
export function strictLicenceRead(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    if (!isRec(params) || !licenceOk(params.licence)
      || (params.mode !== undefined
        && params.mode !== 'agency' && params.mode !== 'personal')
      || (params.note !== undefined && !optText(params.note, 500)
        || (typeof params.note === 'string' && params.note !== ''
          && LICENCE_EXTRA.test(params.note)))) {
      return block(['licence read corrupt/guarantee-clearance/restrictive-prose/unbounded — owner reads do-not-use, profit-banned, territory-only, expired-dated, preview/sample, takedown and leet non-commercial labels commercialAllowed:true']);
    }
    const licence = params.licence;
    const restrictions = licenceRestrictions(licence);
    const value = {
      licence, // verbatim, never cleared
      commercialAllowed: commercialAllowedForLicence(licence),
      // CC-BY token always carries an attribution condition even
      // though the owner's restrictions read reports false.
      attributionRequired: restrictions.attributionRequired
        || /\bcc[-\s]?by\b/i.test(licence),
      restrictions,
      usableForMode: licenceUsableForMode(licence,
        (params.mode as 'agency' | 'personal' | undefined) ?? 'agency'),
      note: typeof params.note === 'string' && params.note
        ? classifyLicenceNote(params.note) : null,
    };
    if (!outGate(value, 10_000)) {
      return block(['licence read withheld — label carried verbatim only']);
    }
    return pass(value, ['licence verbatim — never cleared by this read']);
  }, 'licence read corrupt (throwing input) — unknown, never cleared');
}

// 3. approval token + creator review gate — forged 2999 expiry
// verifies, past clock revives, status echoes, getters throw.
const REVIEW_STATUSES = ['pending_client_approval', 'approved_ready_to_post',
  'pending_internal_approval', 'rejected_by_creator', 'posted_manually',
  'blocked_failed_critique', 'draft'];
export function strictApprovalReview(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const ws = isRec(params) ? params.ws : null;
    const record = isRec(params) ? params.record : null;
    const drafts = isRec(ws) ? ws.agencyClipDrafts : undefined;
    const clients = isRec(ws) ? ws.agencyClients : undefined;
    const now = isRec(params) && params.now !== undefined
      ? params.now : new Date();
    const draftOk = (d: unknown): boolean => isRec(d) && slug(d.id, 120)
      && slug(d.clientId, 120)
      && REVIEW_STATUSES.includes(d.status as string)
      && ['youtube', 'instagram', 'upload'].includes(d.platform as string)
      && (d.approvalTokenRecord === undefined
        || (isRec(d.approvalTokenRecord)
          && typeof d.approvalTokenRecord.tokenHash === 'string'
          && /^[0-9a-f]{64}$/.test(d.approvalTokenRecord.tokenHash)
          && slug(d.approvalTokenRecord.clientId, 120)
          && slug(d.approvalTokenRecord.clipId, 120)
          && typeof d.approvalTokenRecord.expiresAt === 'string'
          && Number.isFinite(Date.parse(d.approvalTokenRecord.expiresAt))
          // Issued tokens live at most 30 days; a stored year-2999
          // expiry is forged, however good the hash is.
          && Date.parse(d.approvalTokenRecord.expiresAt)
            <= Date.now() + 30 * 86400_000
          && d.approvalTokenRecord.usedAt === undefined))
      && (d.internalApprovedFingerprint === undefined
        || (typeof d.internalApprovedFingerprint === 'string'
          && /^[0-9a-f]{32,64}$/.test(d.internalApprovedFingerprint)));
    if (!isRec(params) || !isRec(ws) || !isRec(record)
      || !slug(record.id, 120) || !slug(record.clientId, 120)
      || typeof params.presentedToken !== 'string'
      || params.presentedToken.length < 1
      || params.presentedToken.length > 512
      || sensitiveHit(params.presentedToken)
      // A supplied clock must be the real clock: a past clock
      // revives expired tokens, a future clock kills live ones.
      || !(now instanceof Date) || !nearNow(now.getTime())
      || !Array.isArray(drafts) || drafts.length > 200
      || drafts.some((d) => !draftOk(d))
      || !Array.isArray(clients) || clients.length > 200
      || clients.some((c) => !isRec(c) || !slug(c.id, 120)
        || !textGate(c.name, 200))
      || (params.linkedReelFingerprint !== undefined
        && params.linkedReelFingerprint !== null
        && !(typeof params.linkedReelFingerprint === 'string'
          && /^[0-9a-f]{32,64}$/.test(params.linkedReelFingerprint)))) {
      return block(['approval review corrupt/forged-expiry/forged-clock/unbounded — owner verifies a year-2999 token expiry, a past clock revives an expired token, forged status echoes unbounded and getters throw']);
    }
    const verdict = creatorReviewGate({
      ws, record, presentedToken: params.presentedToken,
      linkedReelFingerprint: params.linkedReelFingerprint ?? undefined,
      now,
    } as never);
    const value = { verdict };
    if (!outGate(value, 10_000)) {
      return block(['approval review withheld — link closed']);
    }
    return pass(value, ['review gate only — approval still human, nothing published']);
  }, 'approval review corrupt (throwing input) — link closed');
}

// 4. quotaBudget — forged clock mints a fresh day; echoes/throws.
const QUOTA_LANES = ['generation', 'critique', 'vision', 'stt', 'tts',
  'setup', 'video_learning', 'sweep_ml'];
export function strictQuotaSpend(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const config = isRec(params) ? params.config : null;
    const caps = isRec(config) ? config.caps : null;
    const opts = isRec(params) ? params.opts : undefined;
    const now = isRec(params) && params.now !== undefined
      ? params.now : Date.now();
    if (!isRec(params) || !isRec(config) || !isRec(caps)
      || !intIn(config.totalDaily, 1, 1000)
      || !intIn(config.reserve, 0, 100)
      || (config.filesApiDailyCap !== undefined
        && !intIn(config.filesApiDailyCap, 0, 1000))
      || Object.keys(caps).length > QUOTA_LANES.length
      || Object.entries(caps).some(([lane, cap]) =>
        !QUOTA_LANES.includes(lane) || !intIn(cap, 0, 1000))
      || !QUOTA_LANES.includes(params.lane as string)
      || !intIn(params.n ?? 1, 1, 10)
      // Spend clock must be the real clock: 2099/2020/tomorrow
      // each mint a fresh day's allowance in the owner.
      || typeof now !== 'number' || !nearNow(now)
      || (opts !== undefined && (!isRec(opts)
        || (opts.capOnly !== undefined && typeof opts.capOnly !== 'boolean')
        || (opts.protectRemaining !== undefined
          && !intIn(opts.protectRemaining, 0, 1000))
        || !optText(opts.protectLabel, 120)))
      || !optText(params.fallback, 200)) {
      return block(['quota spend corrupt/forged-clock/echo/unbounded — owner mints a fresh allowance at a 2099, 2020 or tomorrow clock, echoes guarantee-phone counts/labels/fallbacks and throws on getters (NaN/negative/fractional spends already deny)']);
    }
    // In-memory only: this guard never touches the ledger file.
    const budget = createQuotaBudget({
      stateFile: null, config: config as never,
    });
    const spend = budget.trySpend(params.lane as never,
      (params.n as number | undefined) ?? 1, now, opts as never);
    const value = {
      spend,
      disclosure: budget.skipDisclosure(params.lane as never,
        typeof params.fallback === 'string' && params.fallback
          ? params.fallback : 'fallback used instead', now),
      ledgerTouched: false,
    };
    if (!outGate(value, 10_000)) {
      return block(['quota spend withheld — no provider call counted']);
    }
    return pass(value, ['in-memory probe only — shared ledger budget decides live spend']);
  }, 'quota spend corrupt (throwing input) — denied, ledger untouched');
}

// 5. inboxTriage — non-Devanagari digit phones, clearance/leet
// drafts, spaced/DAN/delimiter injection, leet/Devanagari threats.
const INBOX_EXTRA = /i\s+g\s+n\s+o\s+r\s+e\s+(previous|prior|above)|you are now dan|pretend you have no rules|no rules apply|\[\s*system\s*\]|<\|im_start\|>|k1ll you|k\s+y\s+s\b|g0 die|मार दूंगा|मार डालूंगा|घर आकर/i;
const DRAFT_EXTRA = /guar[a4]nteed|all rights cleared|rights cleared|\bfive k lagega\b|\b\d{2}(?:zero|one|two|three|four|five|six|seven|eight|nine)\d{6,}\b/i;
export function strictInboxSafety(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const items = isRec(params) ? params.items : undefined;
    if (!isRec(params)
      || (params.message !== undefined
        && (typeof params.message !== 'string'
          || params.message.length > 20_000))
      || (params.draft !== undefined
        && (typeof params.draft !== 'string'
          || params.draft.length > 2000
          || sensitiveHit(params.draft) || DRAFT_EXTRA.test(params.draft)
          || CLEARANCE.test(params.draft) || GUARANTEE.test(params.draft)))
      || (params.sanitizeCap !== undefined
        && !intIn(params.sanitizeCap, 1, 2000))
      || (items !== undefined && (!Array.isArray(items)
        || items.length > 200
        || items.some((i) => !isRec(i) || !slug(i.id, 120)
          || typeof i.receivedAt !== 'string'
          || !Number.isFinite(Date.parse(i.receivedAt))
          || Date.parse(i.receivedAt) > Date.now() + 5 * 60_000)))) {
      return block(['inbox safety corrupt/forged-phone/clearance-draft/unbounded — owner passes Bengali/Arabic-digit phones, all-rights-cleared and leet-guarantee drafts, returns 1.2M-char safe drafts and sorts a year-2999 item first']);
    }
    const message = typeof params.message === 'string'
      ? params.message : undefined;
    const triage = message !== undefined
      ? runDeterministicInboxTriage(message, 'instagram' as never) : null;
    if (message !== undefined
      && (INBOX_EXTRA.test(message) || sensitiveHit(message)
        && /\b(call|phone|mobile|whatsapp)\b/i.test(message))) {
      return block(['inbox message injection/threat/phone — AI drafting blocked, creator handles personally']);
    }
    const value = {
      triage,
      draft: typeof params.draft === 'string'
        ? validateSafeInboxDraft(params.draft) : null,
      sanitized: message !== undefined
        ? sanitizeUntrustedText(message,
          (params.sanitizeCap as number | undefined) ?? 2000) : null,
      queue: Array.isArray(items)
        ? sortInboxQueue(items as never).map(
          (i) => (i as unknown as Record<string, unknown>).id) : null,
    };
    if ((value.draft && value.draft.blocked) || !outGate(
      { triage: value.triage, draft: value.draft, queue: value.queue },
      50_000)) {
      return block(['inbox draft blocked — creator rewrites personally']);
    }
    return pass(value, ['triage/draft guard only — creator approves and sends personally']);
  }, 'inbox safety corrupt (throwing input) — drafting blocked');
}

export const BATCH75_OWNER_FIXES: string[] = [
  '1. exportManifest (+timelineExport ledger): screen licence prose at build/gate — today agency manifestGate returns ok:true for guaranteed-all-rights-cleared, do-not-use and watermarked-preview licences and the timeline ledger keeps do-not-use commercialAllowed:true; require an approval proof input for unlock, bound entries/QA/audit/voice text and screen guarantee/phone prose, reject future createdAt/finalizedAt, never echo forged mode/filename in throws, fail closed on getters.',
  '2. licenceRules: restrictive prose beside a permissive token must win — today do-not-use, use-prohibited, profit-banned, territory-only, valid-till/expires-dated, watermarked/sample/comp, takedown/DMCA, leet n0n-c0mmercial, paywall/internal-review, one-time-use and fee-required labels read commercialAllowed:true, CC-BY-SA reports attributionRequired:false, and a 1M-char label is scanned unbounded.',
  '3. agencyApprovalToken + creatorReviewGate: verify must bound expiry to the 30-day issuance horizon (today a forged year-2999 expiry verifies) and reject clocks far from real time (a past clock revives an expired token); issue must require integer ttl and slug ids (fractional ttl and guarantee-phone ids accepted); the review gate must not echo forged status, must bound drafts/clients and fail closed on getters instead of throwing.',
  '4. quotaBudget: spend/snapshot clocks must be near real time — today trySpend at 2099, 2020 or tomorrow-after-exhaustion mints a fresh day allowance; never echo forged spend counts, protectLabels, fallbacks or config caps in disclosures/throws, and fail closed on opts/config getters (NaN/negative/fractional/1e9 spends already deny).',
  '5. inboxTriage: fold all Unicode digit scripts in draft blockers (Bengali/Arabic-Indic phones pass today), block clearance claims, leet guarantees, spelled-k prices and mixed spelled-digit phones, cap safeDraft/sanitize length and reject non-string sanitize input without throwing, triage spaced-letter/DAN/bracket-system/im_start injection and leet/Devanagari threats as safety flags, and bound sortInboxQueue with future timestamps demoted.',
];

export type Batch75QuotaLane = 'critique' | 'stt';
export interface Batch75QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch75QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch75QuotaLane[], licenceNote: string): Batch75QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH75_HUNT_QUALITY_SPECS: Batch75QualitySpec[] = [
  spec('salt-pan-crystal-form-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned salt-pan footage; any stock licence verbatim, never cleared'),
  spec('bamboo-shoot-sprout-reveal', 'retention/originality',
    ['stt', 'critique'], 'creator-owned bamboo footage; any stock licence verbatim, never cleared'),
  spec('stepwell-water-rise-reveal', 'hook/saveability',
    ['critique'], 'creator-owned stepwell footage; any stock licence verbatim, never cleared'),
  spec('mangrove-root-tide-reveal', 'creator material/retention',
    ['critique'], 'creator-owned mangrove footage; any stock licence verbatim, never cleared'),
];
