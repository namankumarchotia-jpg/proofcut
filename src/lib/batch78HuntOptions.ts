// Batch 78 hunt — fresh problem hunt of server trust modules
// not in the batch78 owner set (workspaceIdentity/opsHealth/
// resourceGuards/plainError/setupChecks/store untouched here).
// Probes in-memory only, fake numbers; no network/provider/store.
// Guards only: owners NOT edited; BATCH78_OWNER_FIXES ranks
// source fixes worst-first. Dry, fail-closed, providerCalls 0,
// publishes false, licence verbatim, approval gate untouched.
// Options NAMES ONLY.
// Probed real defects (evidence in batch78Hunt.test.ts):
// searchApiFetch redactSearchSecrets redacts the word Bearer
// but ships the bearer token itself, ships guarantee/clearance
// + Bengali-phone + spelled-phone text verbatim, throws on
// non-string input and is unbounded. providerHealth accepts a
// year-2999 clock (bench entries remembered/retry in 2999),
// 'guaranteed' is a valid provider id, and rotating provider
// ids grow stats/plainSummary unbounded (20k rows probed).
// jobDeadline stageBudgetNote echoes guarantee+Bengali-phone
// stage/fallback text into generationRepairs and throws on a
// getter stage. sourcingDeadline createSourcingBudget echoes a
// guarantee-phone label, a forged 2999 clock sets a 2999
// deadline, trip() echoes guarantee-phone hostClass/reason,
// and noteOnce notes grow unbounded (20k probed).
import { redactSearchSecrets } from '../../server/searchApiFetch';
import {
  ProviderHealthRegistry, isValidProviderId,
} from '../../server/providerHealth';
import { stageBudgetNote } from '../../server/jobDeadline';
import { createSourcingBudget } from '../../server/sourcingDeadline';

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
export function sensitiveHit78(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit78(v)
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


// 1. searchApiFetch — bearer token itself ships, guarantee/
// phone/spelled text ships, non-string throws, unbounded.
export function strictRedactSearchSecrets(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    const text = isRec(params) ? params.text : undefined;
    if (!isRec(params) || typeof text !== 'string' || text.length > 10_000
      || INVISIBLE.test(text) || sensitiveHit78(text)
      || GUARANTEE.test(text) || CLEARANCE.test(text)
      || /\bbearer\s+\S+/i.test(text)) {
      return block(['search secret redaction corrupt/echo — owner ships the bearer token itself plus guarantee/phone/spelled text, throws on non-string and is unbounded']);
    }
    const value = { redacted: redactSearchSecrets(text) };
    if (!outGate(value, 20_000)) return block(['redacted text withheld']);
    return pass(value, ['redaction only — presence of a key is never verification']);
  }, 'search secret redaction corrupt (throwing input) — withheld');
}

// 2. providerHealth — 2999 bench, guarantee provider id,
// unbounded rotating-id stats/summary.
export function strictProviderRemember(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    if (!isRec(params) || !slug(params.provider)
      || GUARANTEE.test(params.provider as string)
      || !Number.isInteger(params.httpStatus)
      || !numIn(params.httpStatus, 100, 599)
      || (params.model !== undefined && !slug(params.model, 120))
      || !numIn(params.nowMs, Date.now() - 5 * 60_000, Date.now() + 5 * 60_000)
      || !Number.isInteger(params.existingSeats)
      || !numIn(params.existingSeats, 0, 511)) {
      return block(['provider health corrupt/forged-clock/unbounded — owner benches seats at year 2999, accepts guarantee provider ids and grows rotating-id stats unbounded']);
    }
    const registry = new ProviderHealthRegistry(() => params.nowMs as number);
    const entry = registry.remember(
      params.provider as string, params.httpStatus as number,
      params.model as string | undefined);
    const value = { entry, validProvider: isValidProviderId(params.provider) };
    if (!entry || !outGate(value, 10_000)) {
      return block(['provider seat not benched — unmeasured, not healthy']);
    }
    return pass(value, ['bench only — a benched seat is not a quality verdict']);
  }, 'provider health corrupt (throwing input) — unmeasured');
}

// 3. jobDeadline — stage/fallback echo, getter throws.
export function strictStageBudgetNote(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    if (!isRec(params) || !textGate(params.stage, 160)
      || !textGate(params.fallback, 160)
      || !numIn(params.budgetMs, 0, 600_000)
      || !numIn(params.capMs, 0, 600_000)
      || !numIn(params.remainingMs, 0, 600_000)
      || !numIn(params.reserveAfterMs, 0, 600_000)) {
      return block(['stage budget note corrupt/echo — owner echoes guarantee-phone stage/fallback into the audit trail and throws on getter stage']);
    }
    const value = { note: stageBudgetNote(params as never) };
    if (!outGate(value, 10_000)) return block(['stage budget note withheld']);
    return pass(value, ['budget disclosure only — no budget invented past the watchdog']);
  }, 'stage budget note corrupt (throwing input) — withheld');
}

// 4. sourcingDeadline — label/trip echo, forged clock,
// unbounded notes.
export function strictSourcingBudget(params: unknown): StrictResult<Record<string, unknown>> {
  return guarded(() => {
    if (!isRec(params) || !textGate(params.label, 120)
      || !numIn(params.budgetMs, 1, 600_000)
      || !numIn(params.nowMs, Date.now() - 5 * 60_000, Date.now() + 5 * 60_000)
      || !Number.isInteger(params.existingNotes)
      || !numIn(params.existingNotes, 0, 255)
      || (params.tripHostClass !== undefined && !textGate(params.tripHostClass, 120))
      || (params.tripReason !== undefined && !textGate(params.tripReason, 300))) {
      return block(['sourcing budget corrupt/echo/forged-clock/unbounded — owner echoes guarantee-phone label and trip text, a 2999 clock sets a 2999 deadline, notes grow unbounded']);
    }
    const budget = createSourcingBudget({
      label: params.label as string,
      budgetMs: params.budgetMs as number,
      now: () => params.nowMs as number,
    });
    const tripNote = params.tripHostClass !== undefined
      ? budget.trip(params.tripHostClass as string,
          (params.tripReason as string | undefined) ?? 'timeout')
      : null;
    const value = {
      label: budget.label, deadlineAtMs: budget.deadlineAtMs,
      budgetMs: budget.budgetMs, remainingMs: budget.remainingMs(),
      tripNote,
    };
    if (!outGate(value, 10_000)) return block(['sourcing budget withheld']);
    return pass(value, ['deadline only — licence/approval gates unchanged']);
  }, 'sourcing budget corrupt (throwing input) — withheld');
}

export const BATCH78_OWNER_FIXES: string[] = [
  '1. searchApiFetch: redactSearchSecrets must redact the bearer token itself (today only the word Bearer is replaced and the token ships), screen guarantee/clearance and phone-shaped text in any script or spelled, bound input length, and fail closed on non-string/getter input instead of throwing.',
  '2. providerHealth: ProviderHealthRegistry must reject forged clocks (a year-2999 now benches seats until 2999), reject guarantee-shaped provider ids, and bound entries/stats/plainSummary so rotating provider ids cannot grow memory and summaries unbounded.',
  '3. jobDeadline: stageBudgetNote must screen stage/fallback text (guarantee+Bengali-phone echoes into generationRepairs today), bound numbers, and fail closed on getter params instead of throwing.',
  '4. sourcingDeadline: createSourcingBudget must screen label and trip hostClass/reason text, reject forged clocks (2999 deadline today), and bound disclosure notes/tripped classes so noteOnce cannot grow unbounded.',
];

export type Batch78QuotaLane = 'critique' | 'stt';
export interface Batch78QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch78QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch78QuotaLane[], licenceNote: string): Batch78QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH78_HUNT_QUALITY_SPECS: Batch78QualitySpec[] = [
  spec('monsoon-drain-swirl-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned street footage; any stock licence verbatim, never cleared'),
  spec('baobab-shadow-sweep-reveal', 'retention/originality',
    ['stt', 'critique'], 'creator-owned savanna footage; any stock licence verbatim, never cleared'),
  spec('ice-cave-drip-echo-reveal', 'hook/saveability',
    ['critique'], 'creator-owned ice-cave footage; any stock licence verbatim, never cleared'),
  spec('dune-crest-sandfall-reveal', 'creator material/retention',
    ['critique'], 'creator-owned dune footage; any stock licence verbatim, never cleared'),
];
