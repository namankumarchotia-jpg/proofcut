// Batch 36 child F — problem hunt + new options (local only, dry).
// Fresh modules probed (not b33 hook/originality/voice/coherence/
// sound/composition, not b34 stake/clip/caption/template/posting/
// timeline/loudness, not b35 bgmArranger/costLedger/exportManifest/
// agencyApprovalToken/creatorReviewGate/distillation/eyesAndEars):
// quotaBudget, providerHealth, memeCard, opsHealth, rateLimit +
// apiGuard, jobDeadline, trendAttestationStore (src/lib).
// Guards are strict + fail-closed: corrupt/unmeasured blocks,
// nothing approves/posts/spends/publishes, licence verbatim never
// cleared, human approval gate stays on. Quality options are dry
// plans targeting originality 1.5 / hook 2.3 / creator material
// 0/8 / sound-off / voice; no score movement claimed dry.
import {
  QUOTA_LANES, type QuotaBudget, type QuotaLane, type FilesApiOp,
} from './quotaBudget';
import { ProviderHealthRegistry, deadProviderTtlMs } from './providerHealth';
import {
  rankMemeTemplatesForPoint, memeTemplateToCandidate,
  type MemeTemplate, type MemePointText, type MemeSelection,
} from './memeCard';
import { verifyAuditChain, healthPayload } from './opsHealth';
import { RateLimiter } from './rateLimit';
import { checkApiRequest } from './apiGuard';
import { stageBudgetMs, critiqueBudgetMs, CRITIQUE_FLOOR_MS, FINALIZE_RESERVE_MS, JOB_WATCHDOG_MS } from './jobDeadline';
import {
  recordPlatformSound, deserializeTrendAttestationStore,
  TREND_ATTESTATION_MAX_SOUNDS, type TrendAttestationStore,
} from '../src/lib/trendAttestationStore';
import type { AuditEvent } from '../src/types/studio';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> { verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null }
const block = <T>(reasons: string[], warnings: string[] = []): StrictResult<T> => ({ verdict: 'block', reasons, warnings, value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> => ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const posInt = (v: unknown, max: number): v is number => fin(v) && Number.isInteger(v) && v >= 1 && v <= max;
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/;
const SLUG = /^[a-z0-9][a-z0-9._-]*$/i;
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const saneClock = (v: unknown): v is number => fin(v) && v > 0 && v < 4_102_444_800_000; // <2100
const figures = (s: string) => [...s.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));

export const BATCH36_OWNER_FIXES = [
  '1 quotaBudget: trySpend(generation, NaN) allowed:true and poisons the ledger (spentToday NaN, reserve drawn, persisted null); trySpend("constructor") allowed via prototype label (disclosure leaks native code text), bogus lane throws in reserveAttempt; reserveFilesApiCall("constructor") allowed; NaN now throws RangeError from quotaDayKey instead of a disclosed denial; -5/0.5 silently become 1. Validate lane/op/n/clock at source, fail closed.',
  '2 apiGuard+rateLimit: checkApiRequest allows POST /%61pi/x and " POST " (method untrimmed) cross-origin, and trusts a spoofed Host equal to Origin; RateLimiter misses trailing-slash /api/setup/test/ (Express non-strict routing still reaches the handler), encoded provider path, and NaN clock yields retryAfterSec NaN. Normalize (decode, collapse, trim) before matching; validate clock/rules.',
  '3 opsHealth: verifyAuditChain([]) and all-unhashed chains return ok:true checked:0 (empty = verified); NaN/Infinity costs hash identically to null (JSON.stringify) and verify ok; healthPayload throws on invalid Date and emits uptimeSec Infinity. Empty/unhashed = unmeasured fail; finite costs; guard dates.',
  '4 trendAttestationStore: deserialize re-attests on load (attestationConfirmed forced true, asOf 9999) so a forged/future-dated (2999) sound with licence "CC0 cleared" loads clean with empty report; >100 sounds silently truncated; recordPlatformSound stores bidi/invisible text and a self-declared "cleared for commercial use" licence verbatim with no evidence field. Require stored confirmation + real asOf on load, disclose truncation, reject invisible text, evidence-gate cleared claims.',
  '5 memeCard: rank returns javascript:/evil-host templates with NaN/negative/Infinity dims and duplicate ids at score 21; memeTemplateToCandidate splices id ../../etc into sourcePageUrl and passes javascript: mediaUrl (licence unknown kept, to its credit); negated point "not better, never prefer" still scores rejection_preference; Hindi intent text scores []. Validate catalogue at ingest, negation veto, Hindi markers.',
  '6 providerHealth: remember("",402)/slash providers accepted, NaN clock benches forever with retryInSec NaN, Infinity latency poisons avgLatencyMs permanently (successes keep counting), a model-seat success clears an account-level 402 bench, deadProviderTtlMs("constructor") returns the Object constructor (prototype leak), not null. Validate ids/status/clock/latency; seat success must not clear account bench.',
  '7 jobDeadline: critiqueBudgetMs(0)=22000 and (-99999)=22000 (floor invented past the watchdog), critiqueBudgetMs(NaN)=NaN, stageBudgetMs NaN cap = NaN, stageBudgetNote prints NaN/Infinity seconds and passes bidi stage names through. Corrupt remaining = 0/disclosed skip, never an invented floor.',
] as const;

/* 1 QUOTA: legacy NaN spend allowed + ledger poisoned, prototype
lane allowed, bogus Files op allowed, NaN clock throws. */
export function strictQuotaSpend(
  budget: QuotaBudget, lane: unknown, n: unknown = 1, now: unknown = Date.now(),
): StrictResult<ReturnType<QuotaBudget['trySpend']>> {
  if (!(QUOTA_LANES as readonly string[]).includes(lane as string)) {
    return block([`lane ${String(lane)} is not a quota lane — legacy allows "constructor" via prototype and throws on other bogus lanes`]);
  }
  if (!posInt(n, 20)) return block([`spend n=${String(n)} must be an integer 1..20 — legacy allows NaN (poisons ledger) and silently rounds -5/0.5 to 1`]);
  if (!saneClock(now)) return block([`clock ${String(now)} is corrupt — legacy throws RangeError instead of denying disclosed`]);
  let snap: ReturnType<QuotaBudget['snapshot']>;
  try { snap = budget.snapshot(now); } catch { return block(['quota snapshot threw — ledger unmeasured, spend denied']); }
  const laneSnap = snap.lanes[lane as QuotaLane];
  if (!laneSnap || !fin(laneSnap.spentToday) || !fin(snap.reserveRemaining) || laneSnap.spentToday < 0) {
    return block(['quota ledger snapshot is corrupt (non-finite spend) — denied until ledger is repaired, never spend uncounted']);
  }
  const result = budget.trySpend(lane as QuotaLane, n, now);
  if (!fin(result.spentToday) || !fin(result.remainingSpendable)) {
    return block(['quota spend returned non-finite accounting — treat as denied, do not call the provider']);
  }
  return pass(result);
}
export function strictFilesApiReserve(
  budget: QuotaBudget, op: unknown, now: unknown = Date.now(),
): StrictResult<ReturnType<QuotaBudget['reserveFilesApiCall']>> {
  if (!['upload', 'poll', 'delete'].includes(op as string)) {
    return block([`Files API op ${String(op)} unknown — legacy allows "constructor" and counts it`]);
  }
  if (!saneClock(now)) return block(['corrupt clock — Files API reserve denied disclosed']);
  return pass(budget.reserveFilesApiCall(op as FilesApiOp, now));
}

/* 2 PROVIDER HEALTH: empty/slash ids, NaN clock bench-forever,
Infinity latency poisons average, seat success clears 402. */
export function strictProviderRemember(
  reg: ProviderHealthRegistry, provider: unknown, httpStatus: unknown, model?: unknown, now: unknown = Date.now(),
): StrictResult<unknown> {
  if (!cleanText(provider, 64) || !SLUG.test(provider) || provider.includes('/')) {
    return block([`provider ${String(provider)} must be a plain slug — legacy benches "" and "a/b" (summary then splits on /)`]);
  }
  if (!posInt(httpStatus, 599) || deadProviderTtlMs(httpStatus) === null) {
    return block([`httpStatus ${String(httpStatus)} has no bench TTL — legacy ttl lookup leaks the Object constructor for "constructor"`]);
  }
  if (model !== undefined && (!cleanText(model, 96) || model.includes('/') || model.includes('..'))) {
    return block([`model ${String(model)} corrupt — legacy keys the seat "provider/model/../../etc"`]);
  }
  if (!saneClock(now)) return block(['corrupt clock — legacy benches forever with retryInSec NaN']);
  return pass(reg.remember(provider, httpStatus, model as string | undefined));
}
export function strictProviderSuccess(
  reg: ProviderHealthRegistry, provider: unknown, latencyMs?: unknown, model?: unknown,
): StrictResult<{ recorded: true }> {
  if (!cleanText(provider, 64) || !SLUG.test(provider)) return block(['provider must be a plain slug']);
  if (latencyMs !== undefined && (!fin(latencyMs) || latencyMs < 0 || latencyMs > 600_000)) {
    return block([`latencyMs ${String(latencyMs)} corrupt — legacy Infinity poisons avgLatencyMs permanently while successes keep counting`]);
  }
  if (model !== undefined && reg.isDead(provider)) {
    return block(['account-level bench is live — a single model-seat success must not clear a 402/401 account bench (legacy clears both)']);
  }
  reg.recordSuccess(provider, latencyMs as number | undefined, model as string | undefined);
  return pass({ recorded: true });
}

/* 3 MEME: javascript:/evil URLs, corrupt dims, duplicate ids,
negated intent still scores, licence unknown must stay verbatim. */
export function strictMemeSelection(
  memes: unknown, point: unknown, limit: unknown = 5,
): StrictResult<Array<MemeSelection & { licence: 'licence unknown'; commercialAllowed: false }>> {
  if (!Array.isArray(memes) || memes.length === 0 || memes.length > 500) return block(['meme catalogue must be a non-empty array (<=500) — empty is unmeasured, not a slot to fill']);
  if (!isRec(point)) return block(['meme point is not an object']);
  const text = [point.label, point.spokenLine, point.visualQuery].filter((v) => typeof v === 'string').join(' ');
  if (!text.trim() || INVISIBLE.test(text)) return block(['meme point text missing or carries invisible/bidi controls']);
  if (/\b(not|never|no|isn'?t|don'?t)\b/i.test(text)) {
    return block(['point text is negated — legacy still scores the negated intent (e.g. "not better, never prefer" -> rejection_preference); rephrase or skip the card']);
  }
  if (!posInt(limit, 10)) return block([`limit ${String(limit)} must be 1..10 — legacy NaN limit silently returns []`]);
  const seen = new Set<string>(); const clean: MemeTemplate[] = []; const reasons: string[] = [];
  memes.forEach((raw, i) => {
    if (!isRec(raw)) { reasons.push(`template ${i + 1} is not an object`); return; }
    const { id, name, url, width, height } = raw as Record<string, unknown>;
    if (!cleanText(id, 32) || !/^[a-z0-9-]+$/i.test(id)) { reasons.push(`template ${i + 1} id corrupt (legacy splices ../../etc into sourcePageUrl)`); return; }
    if (seen.has(id)) { reasons.push(`duplicate template id ${id} — legacy ranks both copies`); return; }
    seen.add(id);
    if (!cleanText(name, 120)) { reasons.push(`template ${id} name corrupt/invisible`); return; }
    let host = '';
    try { const u = new URL(url as string); host = u.hostname; if (u.protocol !== 'https:') throw new Error('scheme'); }
    catch { reasons.push(`template ${id} url is not https — legacy ranks javascript: URLs`); return; }
    if (!/(^|\.)imgflip\.com$/i.test(host)) { reasons.push(`template ${id} host ${host} is not Imgflip — provenance unmeasured`); return; }
    if (!posInt(width, 10000) || !posInt(height, 10000)) { reasons.push(`template ${id} dims corrupt — legacy ranks NaN/-5/Infinity dims`); return; }
    clean.push({ id, name, url: url as string, width, height });
  });
  if (reasons.length) return block(reasons);
  const ranked = rankMemeTemplatesForPoint(clean, point as MemePointText, limit);
  if (!ranked.length) return block(['no meme intent measured for this point (Hindi intent text also scores [] in legacy) — honest empty slot, never a random card']);
  return pass(ranked.map((s) => ({ ...s, licence: 'licence unknown' as const, commercialAllowed: false as const })),
    ['licence unknown, commercialAllowed false — human approval gate is the control, never cleared here']);
}
export function strictMemeCandidate(meme: unknown): StrictResult<ReturnType<typeof memeTemplateToCandidate> & { commercialAllowed: false }> {
  const sel = strictMemeSelection([meme], { label: 'better choice prefer' }, 1);
  // Reuse catalogue validation only; intent match is not required here.
  if (sel.verdict === 'block' && !sel.reasons.some((r) => r.startsWith('no meme intent'))) return block(sel.reasons);
  const m = meme as MemeTemplate;
  return pass({ ...memeTemplateToCandidate(m), licence: 'licence unknown', commercialAllowed: false },
    ['licence unknown verbatim — approval gate rules']);
}

/* 4 OPS HEALTH: empty/unhashed audit chain verifies ok, NaN cost
hashes as null, health payload throws / Infinity uptime. */
export function strictVerifyAuditChain(events: unknown): StrictResult<{ checked: number }> {
  if (!Array.isArray(events) || events.length === 0) {
    return block(['audit chain is empty — legacy returns ok:true checked:0; empty is unmeasured, not verified']);
  }
  const ids = new Set<string>(); const reasons: string[] = [];
  events.forEach((raw, i) => {
    if (!isRec(raw)) { reasons.push(`event ${i + 1} is not an object`); return; }
    if (!cleanText(raw.id, 128)) reasons.push(`event ${i + 1} id corrupt`);
    else if (ids.has(raw.id)) reasons.push(`duplicate audit event id ${raw.id}`);
    else ids.add(raw.id);
    if (typeof raw.hash !== 'string' || !/^[0-9a-f]{64}$/.test(raw.hash)) {
      reasons.push(`event ${String(raw.id)} has no valid hash — legacy skips unhashed events and still returns ok`);
    }
    for (const f of ['costUsd', 'costInr'] as const) {
      if (!fin(raw[f]) || (raw[f] as number) < 0) reasons.push(`event ${String(raw.id)} ${f}=${String(raw[f])} corrupt — legacy NaN/Infinity hash identically to null and verify ok`);
    }
    if (typeof raw.timestamp !== 'string' || !Number.isFinite(Date.parse(raw.timestamp))) {
      reasons.push(`event ${String(raw.id)} timestamp corrupt`);
    }
  });
  if (reasons.length) return block(reasons);
  const v = verifyAuditChain(events as AuditEvent[]);
  if (!v.ok || v.checked !== events.length) return block([`audit chain broken at ${v.brokenAt ?? 'unknown'} (checked ${v.checked}/${events.length})`]);
  return pass({ checked: v.checked });
}
export function strictHealthPayload(input: unknown): StrictResult<ReturnType<typeof healthPayload>> {
  if (!isRec(input)) return block(['health input is not an object']);
  if (!cleanText(input.version, 64)) return block(['version corrupt']);
  if (!fin(input.uptimeSec) || input.uptimeSec < 0 || input.uptimeSec > 31_536_000) {
    return block([`uptimeSec ${String(input.uptimeSec)} corrupt — legacy emits Infinity`]);
  }
  for (const f of ['profileCount', 'knowledgeCount'] as const) {
    if (!fin(input[f]) || !Number.isInteger(input[f]) || (input[f] as number) < 0 || (input[f] as number) > 1_000_000) {
      return block([`${f} ${String(input[f])} must be a bounded non-negative integer — legacy reports NaN/1e9 as evidence`]);
    }
  }
  if (input.now !== undefined && (!(input.now instanceof Date) || !Number.isFinite(input.now.getTime()))) {
    return block(['now is an invalid Date — legacy throws RangeError']);
  }
  return pass(healthPayload(input as Parameters<typeof healthPayload>[0]));
}

/* 5 REQUEST GUARD: encoded path / untrimmed method bypass apiGuard;
trailing slash bypasses rate limiter; NaN clock retry NaN. */
export function normalizeRequestPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw || raw.length > 2048 || INVISIBLE.test(raw)) return null;
  let p = raw.split(/[?#]/)[0];
  for (let i = 0; i < 3; i++) {
    try { const d = decodeURIComponent(p); if (d === p) break; p = d; } catch { return null; }
  }
  p = p.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  if (!p.startsWith('/')) p = `/${p}`;
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p.toLowerCase();
}
export function strictCheckApiRequest(input: unknown): StrictResult<{ allowed: true; normalizedPath: string }> {
  if (!isRec(input)) return block(['api guard input is not an object']);
  const method = typeof input.method === 'string' ? input.method.trim().toUpperCase() : '';
  if (!/^[A-Z]+$/.test(method)) return block([`method ${String(input.method)} corrupt — legacy " POST " bypasses the mutating-method set`]);
  const path = normalizeRequestPath(input.path);
  if (!path) return block(['path corrupt/undecodable — blocked, never waved through']);
  const verdict = checkApiRequest({
    method, path,
    origin: input.origin as string | null | undefined,
    host: input.host as string | null | undefined,
    forwardedHost: input.forwardedHost as string | null | undefined,
    allowedOrigin: input.allowedOrigin as string | null | undefined,
    secFetchSite: input.secFetchSite as string | null | undefined,
  });
  if (!verdict.allowed) return block([verdict.reason]);
  const warnings: string[] = [];
  if (path.startsWith('/api/') && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && !input.origin) {
    warnings.push('no Origin header — CSRF guard passes by design; this is not authentication, token layers must still apply');
  }
  return pass({ allowed: true, normalizedPath: path }, warnings);
}
export function strictRateCheck(
  limiter: RateLimiter, method: unknown, path: unknown, clientKey: unknown, now: unknown = Date.now(),
): StrictResult<{ limited: boolean; bucket?: string; retryAfterSec?: number }> {
  if (!saneClock(now)) return block(['corrupt clock — legacy NaN clock yields retryAfterSec NaN and a broken Retry-After header']);
  const m = typeof method === 'string' ? method.trim().toUpperCase() : '';
  const p = normalizeRequestPath(path);
  if (!/^[A-Z]+$/.test(m) || !p) return block(['method/path corrupt — rate check blocked fail-closed']);
  if (!cleanText(clientKey, 128)) return block(['clientKey missing/corrupt — rotating/empty keys defeat per-client limits']);
  const hit = limiter.check(m, p, clientKey);
  if (!hit) return pass({ limited: false });
  if (!fin(hit.retryAfterSec) || hit.retryAfterSec < 1) return block(['rate limiter returned corrupt retryAfterSec — treat as limited']);
  return pass({ limited: true, bucket: hit.bucket, retryAfterSec: hit.retryAfterSec });
}

/* 6 JOB DEADLINE: critique floor invented past watchdog, NaN
budgets/notes, bidi stage names. */
export function strictStageBudget(params: unknown): StrictResult<{ budgetMs: number; skip: boolean }> {
  if (!isRec(params)) return block(['stage budget params are not an object']);
  const { capMs, remainingMs, reserveAfterMs, floorMs } = params as Record<string, unknown>;
  for (const [k, v] of Object.entries({ capMs, remainingMs, reserveAfterMs })) {
    if (!fin(v) || v < 0 || v > JOB_WATCHDOG_MS) return block([`${k}=${String(v)} must be finite within the ${JOB_WATCHDOG_MS}ms watchdog — legacy NaN cap returns NaN, Infinity remaining is silently capped`]);
  }
  if (floorMs !== undefined && (!fin(floorMs) || floorMs < 0 || floorMs > (capMs as number))) {
    return block([`floorMs=${String(floorMs)} exceeds cap — floor must never invent time past the cap`]);
  }
  const budgetMs = stageBudgetMs({ capMs: capMs as number, remainingMs: remainingMs as number, reserveAfterMs: reserveAfterMs as number, floorMs: floorMs as number | undefined });
  if (!fin(budgetMs)) return block(['stage budget computed non-finite — stage skipped disclosed']);
  return pass({ budgetMs, skip: budgetMs < 5_000 });
}
export function strictCritiqueBudget(remainingMs: unknown): StrictResult<{ budgetMs: number }> {
  if (!fin(remainingMs) || remainingMs < 0 || remainingMs > JOB_WATCHDOG_MS) {
    return block([`remainingMs=${String(remainingMs)} corrupt — legacy critiqueBudgetMs(0)=${CRITIQUE_FLOOR_MS} invents a floor past the watchdog and NaN returns NaN; critique is unmeasured, draft must not ship as critiqued`]);
  }
  if (remainingMs < CRITIQUE_FLOOR_MS + FINALIZE_RESERVE_MS) {
    return block([`only ${remainingMs}ms left, critique floor+finalize needs ${CRITIQUE_FLOOR_MS + FINALIZE_RESERVE_MS}ms — disclosed skip, never an invented ${CRITIQUE_FLOOR_MS}ms window`]);
  }
  return pass({ budgetMs: critiqueBudgetMs(remainingMs) });
}

/* 7 TREND ATTESTATION: load re-attests forged/future sounds,
silent truncation, bidi text, self-declared cleared licence. */
const CLEARED_CLAIM = /\b(cleared|cc0|public domain|commercial(ly)? (use )?(allowed|ok|cleared)|no attribution)\b/i;
export function strictRecordPlatformSound(
  store: TrendAttestationStore, input: unknown, opts: { asOfDate: unknown; licenceEvidenceUrl?: unknown },
): StrictResult<ReturnType<typeof recordPlatformSound>> {
  if (!isRec(input)) return block(['platform sound input is not an object']);
  for (const f of ['title', 'attestedBy', 'licence'] as const) {
    const v = input[f];
    if (v !== undefined && v !== null && (typeof v !== 'string' || INVISIBLE.test(v))) {
      return block([`${f} carries invisible/bidi controls — legacy stores "Song\u202e licence cleared" verbatim into disclosures`]);
    }
  }
  if (typeof input.licence === 'string' && CLEARED_CLAIM.test(input.licence)) {
    const ev = opts.licenceEvidenceUrl;
    let ok = false;
    try { ok = typeof ev === 'string' && new URL(ev).protocol === 'https:'; } catch { ok = false; }
    if (!ok) return block(['licence claims cleared/CC0/commercial-allowed with no https evidence URL — self-declared clearance is licence laundering; record the verbatim note only with evidence, still never cleared here']);
  }
  if (typeof opts.asOfDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(opts.asOfDate)) return block(['asOfDate must be a strict YYYY-MM-DD date']);
  const result = recordPlatformSound(store, input as Parameters<typeof recordPlatformSound>[1], { asOfDate: opts.asOfDate });
  if (!result.ok) return block(result.errors);
  return pass(result, ['licence recorded verbatim, never cleared here; approval gate on, auto-publish off']);
}
export function strictDeserializeTrendStore(
  raw: unknown, asOfDate: unknown,
): StrictResult<ReturnType<typeof deserializeTrendAttestationStore>> {
  if (typeof asOfDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)) return block(['asOfDate required — legacy loads with asOf 9999 so future-dated attestations pass']);
  if (typeof raw !== 'string' || !raw) return block(['saved trend store missing — unmeasured, supply nothing invented']);
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return block(['saved trend store unreadable — unmeasured, supply nothing invented']); }
  if (!isRec(parsed)) return block(['saved trend store is not a record']);
  const sounds = Array.isArray(parsed.platformSounds) ? parsed.platformSounds : [];
  const reasons: string[] = [];
  if (sounds.length > TREND_ATTESTATION_MAX_SOUNDS) {
    reasons.push(`${sounds.length} saved sounds over cap ${TREND_ATTESTATION_MAX_SOUNDS} — legacy silently truncates the tail`);
  }
  sounds.forEach((rawSound, i) => {
    if (!isRec(rawSound)) { reasons.push(`saved sound ${i + 1} is not an object`); return; }
    if (rawSound.attestationConfirmed !== true) {
      reasons.push(`saved sound ${String(rawSound.id ?? i + 1)} has no stored attestation confirmation — legacy forces attestationConfirmed:true on load, re-attesting forged entries`);
    }
    if (typeof rawSound.attestedAt === 'string' && rawSound.attestedAt > asOfDate) {
      reasons.push(`saved sound ${String(rawSound.id ?? i + 1)} attested in the future (${rawSound.attestedAt} > ${asOfDate}) — legacy 9999 asOf lets it load clean`);
    }
    if (typeof rawSound.licence === 'string' && CLEARED_CLAIM.test(rawSound.licence)) {
      reasons.push(`saved sound ${String(rawSound.id ?? i + 1)} licence claims clearance ("${rawSound.licence}") with no evidence on record`);
    }
  });
  if (reasons.length) return block(reasons);
  return pass(deserializeTrendAttestationStore(raw));
}

/* ---- Quality options (dry plans; live specs quota-counted) ---- */
export interface Batch36QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; licenceNote: string;
}
export const BATCH36_QUALITY_SPECS: Batch36QualitySpec[] = [
  { id: 'local-proof-originality', driver: 'originality 1.5', dryPlan: ['creator supplies one own local observation/photo', 'script must cite that supplied proof, no stock claim'], liveQuotaLanes: ['generation', 'critique'], approvalGate: 'human_approval_required', autoPublish: false, licenceNote: 'creator material only; any stock stays licence-verbatim, never cleared' },
  { id: 'hook-figure-ledger', driver: 'hook 2.3', dryPlan: ['hook line carries a figure verbatim from supplied stake', 'open loop resolves in scene 3+, ledger checked dry'], liveQuotaLanes: ['generation', 'critique'], approvalGate: 'human_approval_required', autoPublish: false, licenceNote: 'no asset licence implied' },
  { id: 'one-take-desk-proof', driver: 'creator material 0/8', dryPlan: ['<=2 takes, <=10s total, phone on desk', 'take 1 hook to camera, take 2 proof object/screen'], liveQuotaLanes: ['stt', 'critique'], approvalGate: 'human_approval_required', autoPublish: false, licenceNote: 'creator-owned footage' },
  { id: 'mute-first-storyboard', driver: 'sound-off', dryPlan: ['caption-only storyboard pass before voice', 'each scene readable muted in <=2s'], liveQuotaLanes: ['critique'], approvalGate: 'human_approval_required', autoPublish: false, licenceNote: 'no asset licence implied' },
  { id: 'voice-hook-rehearsal', driver: 'voice', dryPlan: ['creator records hook line 3 ways, pick by supplied transcript match', 'no cloned/unknown voice ships'], liveQuotaLanes: ['stt'], approvalGate: 'human_approval_required', autoPublish: false, licenceNote: 'creator voice only; TTS licence verbatim if used' },
];

function stakeGate(stake: unknown): StrictResult<string> {
  if (!cleanText(stake, 500)) return block(['supplied stake missing/corrupt/invisible — nothing invented to fill it']);
  if (/\[.*\]|placeholder|lorem|todo/i.test(stake)) return block(['stake is a placeholder — withheld']);
  return pass(stake.trim());
}
export function planLocalProofOriginality(input: unknown): StrictResult<{ spec: Batch36QualitySpec; steps: string[] }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input.stake); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.localProof, 300)) return block(['localProof (own observation/photo description) required — originality cannot be stock-sourced']);
  return pass({ spec: BATCH36_QUALITY_SPECS[0], steps: [
    `Open on the supplied local proof: ${input.localProof.trim()}`,
    `Tie it to the stake verbatim: ${stake.value}`,
    'Name what only the creator could have seen/done — that is the originality claim, checked by critique, not asserted.',
  ] });
}
export function planHookFigureLedger(input: unknown): StrictResult<{ spec: Batch36QualitySpec; hookLine: string; resolveScene: number }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input.stake); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.hookLine, 160)) return block(['hookLine missing/corrupt']);
  const stakeFigs = figures(stake.value!); const hookFigs = figures(input.hookLine);
  if (hookFigs.some((f) => !stakeFigs.includes(f))) return block([`hook figure(s) ${hookFigs.join(',')} not in supplied stake — invented figure withheld`]);
  if (stakeFigs.length && !hookFigs.length) return block(['stake carries a figure the hook omits — hook 2.3 driver: lead with the supplied number']);
  if (!posInt(input.resolveScene, 12) || (input.resolveScene as number) < 3) return block(['resolveScene must be >=3 — payoff in scene 1-2 kills the open loop']);
  return pass({ spec: BATCH36_QUALITY_SPECS[1], hookLine: input.hookLine.trim(), resolveScene: input.resolveScene as number });
}
export function planOneTakeDeskProof(input: unknown): StrictResult<{ spec: Batch36QualitySpec; takes: Array<{ take: number; seconds: number; shot: string }> }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input.stake); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.proofObject, 160)) return block(['proofObject required — creator material 0/8 needs a real thing on camera']);
  return pass({ spec: BATCH36_QUALITY_SPECS[2], takes: [
    { take: 1, seconds: 4, shot: `Hook to camera, stake verbatim: ${stake.value}` },
    { take: 2, seconds: 6, shot: `Show ${input.proofObject.trim()} filling frame; no stock substitute` },
  ] });
}
export function planMuteFirstStoryboard(input: unknown): StrictResult<{ spec: Batch36QualitySpec; scenes: Array<{ scene: number; caption: string; readableMuted: boolean }> }> {
  if (!isRec(input) || !Array.isArray(input.captions) || input.captions.length < 3 || input.captions.length > 12) {
    return block(['captions must be 3..12 supplied lines — sound-off check needs the real caption track']);
  }
  const reasons: string[] = [];
  const scenes = (input.captions as unknown[]).map((c, i) => {
    const ok = cleanText(c, 90) && (c as string).trim().split(/\s+/).length <= 12;
    if (!ok) reasons.push(`caption ${i + 1} unreadable muted (missing/corrupt/>12 words)`);
    return { scene: i + 1, caption: typeof c === 'string' ? c.trim() : '', readableMuted: ok };
  });
  if (reasons.length) return block(reasons);
  return pass({ spec: BATCH36_QUALITY_SPECS[3], scenes });
}
export function planVoiceHookRehearsal(input: unknown): StrictResult<{ spec: Batch36QualitySpec; steps: string[] }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input.stake); if (stake.verdict === 'block') return block(stake.reasons);
  if (input.voiceSource !== 'creator_take') {
    return block([`voiceSource ${String(input.voiceSource)} — only a creator take rehearses here; unknown/cloned voice never ships unlabelled`]);
  }
  return pass({ spec: BATCH36_QUALITY_SPECS[4], steps: [
    'Record the hook line 3 ways (flat / urgent / quiet), <=4s each.',
    'Transcribe dry (stt lane counted live); pick the take whose transcript matches the stake figures verbatim.',
    'Human approves the pick; nothing auto-publishes.',
  ] });
}
