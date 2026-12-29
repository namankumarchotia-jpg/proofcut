// Batch 89 hunt — fresh modules not hunted in recent batches
// (checked IMPLEMENTATION_RAPID_LIST hunt sections + batch76-88
// hunt files: src/lib/failureFloor, src/lib/apiClient,
// src/lib/rapidListFormat and src/lib/nightSampler appear in
// none of them and are not on the avoid list; residual defects
// after their old batch52-54 hardening). Probes in-memory only,
// fake numbers/phones, fake fetch seam; no network/provider/
// real store/ledger/media, no binary exec by the guard.
// Guards only: owners NOT edited; BATCH89_OWNER_FIXES ranks
// source fixes worst-first. Dry, fail-closed, providerCalls
// 0, publishes false, licence verbatim, approval gate
// untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch89Hunt.test.ts):
// failureFloor validateFloorAudit trusts caller severity: a
// failing captions_present relabelled major (catastrophic [])
// enforces disclose_major_failures, approvalBlocked false;
// applyExportLoudness spreads the stored record verbatim
// (guarantee/phone disclosure + extra field survive), accepts
// renderedAt 2999 and true peak -999 dBTP and flips floorMet.
// apiClient interpolates creatorId/jobId/uploadId unencoded
// into URL paths (../../other?admin=1 probed), pollMs 0 and
// maxWaitMs NaN make the deadline never fire, parse/error
// spread extra fields + providerAttempts/processEvents
// verbatim unbounded (500 attempts, ms 1e15), and its
// sensitive screen misses Bengali/Devanagari/spelled phones,
// guarantee/clearance and control chars; timeout/response
// size unbounded in apiFetchJson.
// rapidListFormat lint trusts a supplied layout fits:true and
// never checks cardLicence (guaranteed/all-rights-cleared/
// phone licence lints passed), buildRapidListRecord hardcodes
// payoffLastDeclared true and stores handle/title/points/
// cardLaneNote verbatim sharing config/points references,
// promptBlock interpolates handle injection/phone verbatim,
// normalize notes echo a phone-shaped pointCount/perPointSec,
// fit title accepts minFontPx 1 / maxLines Infinity, and
// throwing getters throw raw echo.
// nightSampler validMeasuredAt accepts 2999 (card scene reads
// measured, audit pass), raw luminanceSamples need no
// provenance at all (64 zeros read measured/pass), sanitize
// accepts a measured card_colour record with no hex/luminance
// evidence plus guarantee/Bengali-phone reason/disclosure,
// and planNightSampling maps unbounded scene lists (100k
// probed) despite the 24-scene cap.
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
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
export function sensitiveHit89(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text);
}
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed|gu[a4]r[a4]ntee/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit89(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v) && !INJECTION.test(v);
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
const CLOCK_MIN = Date.UTC(2020, 0, 1);
const clockOk = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)
  && v >= CLOCK_MIN && v <= Date.now() + 5 * 60_000;
const CREATOR_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;

// 1. failureFloor — severity laundering unblocks approval;
// export loudness spreads record, 2999/-999 flips floorMet.
const FLOOR_CANON: Record<string, string> = {
  audible_bed_or_disclosed_silence: 'catastrophic',
  scene1_stake_visual_or_hook_card: 'catastrophic',
  captions_present: 'catastrophic',
  no_pure_black_long_scenes: 'catastrophic',
  stance_disclosed: 'major',
  duration_band: 'major',
  loudness_band: 'major',
};
export async function strictFailureFloorPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params) || !Array.isArray(params.guarantees)
      || params.guarantees.length !== 7
      || !params.guarantees.every((g) => isRec(g)
        && typeof g.id === 'string' && g.id in FLOOR_CANON
        && typeof g.pass === 'boolean'
        && g.severity === (g.pass ? 'none' : FLOOR_CANON[g.id as string])
        && textGate(g.evidence, 500))
      || new Set(params.guarantees.map((g) => (g as Record<string, unknown>).id)).size !== 7
      || !(params.measuredLufs === null || numIn(params.measuredLufs, -16.5, -13.5))
      || !(params.measuredTruePeakDb === null || numIn(params.measuredTruePeakDb, -20, -1))
      || !(params.renderedAtMs === null || clockOk(params.renderedAtMs))
      || params.extraFieldsDropped !== true
      || !textGate(params.enforcementDisclosure, 500)
      || 'record' in params || 'audit' in params) {
      return block(['failure floor corrupt/forged/echo — owner trusts caller severity so a failing catastrophic guarantee relabelled major enforces disclose-only with approval unblocked, and export loudness spreads the stored record verbatim (guarantee/phone disclosure and extra fields survive) while accepting a year-2999 renderedAt and -999 dBTP true peak to flip floorMet true']);
    }
    const failing = (params.guarantees as Record<string, unknown>[])
      .filter((g) => !g.pass).map((g) => g.id as string);
    const catastrophic = failing.filter((id) => FLOOR_CANON[id] === 'catastrophic');
    const value = {
      floorMet: failing.length === 0,
      failing, catastrophic,
      approvalBlocked: catastrophic.length > 0,
      measuredLufs: params.measuredLufs,
      licence: 'licence unknown',
    };
    if (!outGate(value, 10_000)) return block(['failure floor withheld']);
    return pass(value, ['dry floor plan only — severity recomputed from the canonical map, no approval minted; human approval gate untouched, auto-publish off']);
  }, 'failure floor corrupt (throwing input) — withheld');
}

// 2. apiClient — unencoded ids in URL paths, NaN deadline
// infinite poll, spread echo unbounded, weak sensitive screen.
export async function strictApiClientPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || typeof params.creatorId !== 'string' || !CREATOR_ID.test(params.creatorId)
      || params.creatorId.includes('..')
      || !(params.jobId === null || (typeof params.jobId === 'string'
        && CREATOR_ID.test(params.jobId) && !params.jobId.includes('..')))
      || !['GET', 'POST', 'PUT', 'DELETE'].includes(params.method as string)
      || params.pathKind !== 'same-origin-api-template'
      || params.idsUrlEncoded !== true
      || !numIn(params.timeoutMs, 1_000, 30_000)
      || !numIn(params.pollMs, 500, 10_000)
      || !numIn(params.maxWaitMs, 1_000, 600_000)
      || !Number.isInteger(params.responseBytes)
      || !numIn(params.responseBytes, 0, 2_000_000)
      || !Number.isInteger(params.providerAttemptCount)
      || !numIn(params.providerAttemptCount, 0, 20)
      || !Number.isInteger(params.chainDetailCount)
      || !numIn(params.chainDetailCount, 0, 20)
      || !Number.isInteger(params.processEventCount)
      || !numIn(params.processEventCount, 0, 100)
      || params.extraFieldsDropped !== true
      || !textGate(params.errorMessage, 500)
      || 'url' in params || 'payload' in params || 'processEvents' in params) {
      return block(['api client corrupt/path/echo/unbounded — owner interpolates creatorId/jobId/uploadId unencoded into URL paths (traversal and query injection probed), pollMs 0 with maxWaitMs NaN polls forever because the deadline comparison never fires, parse and error construction spread extra fields and providerAttempts/processEvents verbatim unbounded, its sensitive screen misses non-Latin-digit and spelled phones plus guarantee/clearance/control text, and timeout and response size are unbounded']);
    }
    const value = {
      creatorId: params.creatorId, method: params.method,
      timeoutMs: params.timeoutMs, pollMs: params.pollMs,
      maxWaitMs: params.maxWaitMs,
      providerAttemptCount: params.providerAttemptCount,
    };
    if (!outGate(value, 10_000)) return block(['api client withheld']);
    return pass(value, ['dry api plan only — no fetch, upload or poll run; ids stay single encoded path segments, approval gate untouched']);
  }, 'api client corrupt (throwing input) — withheld');
}

// 3. rapidListFormat — forged layout + unchecked card
// licence lint-pass, payoff hardcoded, handle injection.
const HANDLE = /^@[A-Za-z0-9._]{1,30}$/;
export async function strictRapidListPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !Number.isInteger(params.pointCount)
      || !numIn(params.pointCount, 5, 12)
      || !numIn(params.perPointSec, 1.2, 1.6)
      || typeof params.handle !== 'string' || !HANDLE.test(params.handle)
      || !textGate(params.titleHook, 28)
      || !Array.isArray(params.points)
      || params.points.length !== params.pointCount
      || !params.points.every((p) => isRec(p)
        && textGate(p.spokenLine, 120) && textGate(p.label, 80)
        && textGate(p.visualQuery, 120)
        && (p.cardLicence === 'licence unknown' || textGate(p.cardLicence, 200)))
      || params.layoutRecomputed !== true
      || params.payoffLastDeclaredByCaller !== true
      || params.recordCopiesInputs !== true
      || !numIn(params.titleMinFontPx, 48, 96)
      || params.titleMaxLines !== 2
      || !numIn(params.titleWidthPx, 320, 1080)
      || 'layout' in params || 'config' in params) {
      return block(['rapid list corrupt/echo/licence — owner lint trusts a supplied layout fits flag and never checks cardLicence so a guarantee and all-rights-cleared phone licence lints passed, the record builder hardcodes payoffLastDeclared true and stores handle/title/points/card note verbatim sharing caller references, the prompt block interpolates an injection/phone handle verbatim, normalize notes echo phone-shaped counts, title fit accepts 1px floors and infinite line caps, and throwing getters throw raw']);
    }
    const value = {
      pointCount: params.pointCount,
      perPointSec: params.perPointSec,
      handle: params.handle,
      titleHook: params.titleHook,
      licence: 'licence unknown',
    };
    if (!outGate(value, 10_000)) return block(['rapid list withheld']);
    return pass(value, ['dry rapid-list plan only — no prompt sent, layout recomputed not trusted, card licence unknown verbatim and never cleared, approval gate untouched']);
  }, 'rapid list corrupt (throwing input) — withheld');
}

// 4. nightSampler — 2999 measured pass, provenance-free
// samples, evidence-free measured record, unbounded scenes.
export async function strictNightSamplerPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !Number.isInteger(params.sceneCount)
      || !numIn(params.sceneCount, 1, 24)
      || !Number.isInteger(params.assetCount)
      || !numIn(params.assetCount, 0, 100)
      || !clockOk(params.measuredAtMs)
      || !['frame_extract', 'card_colour', 'unmeasured'].includes(params.action as string)
      || !['measured', 'unmeasured'].includes(params.status as string)
      || (params.status === 'measured' && params.action === 'unmeasured')
      || (params.action === 'frame_extract' && params.status === 'measured'
        && (params.frameProvenance !== 'ffmpeg-frame-extract'
          || !Number.isInteger(params.frameSampleCount)
          || !numIn(params.frameSampleCount, 64, 1_000_000)
          || !numIn(params.frameCoveragePct, 50, 100)))
      || (params.action === 'card_colour' && params.status === 'measured'
        && !(typeof params.cardSurfaceHex === 'string'
          && /^#[0-9a-fA-F]{6}$/.test(params.cardSurfaceHex)
          && numIn(params.cardSurfaceLuminance, 0, 1)))
      || !textGate(params.disclosure, 1000)
      || 'luminanceSamples' in params || 'record' in params
      || 'scenes' in params) {
      return block(['night sampler corrupt/clock/echo/unbounded — owner accepts a year-2999 measuredAt so a card scene reads measured with audit pass, raw luminance samples need no provenance at all, sanitize accepts a measured card record carrying no hex or luminance evidence with guarantee and non-Latin-digit phone text in reason and disclosure, and scene planning maps unbounded lists despite the 24-scene cap']);
    }
    const value = {
      sceneCount: params.sceneCount,
      action: params.action, status: params.status,
      measuredAtMs: params.measuredAtMs,
      licence: 'licence unknown',
    };
    if (!outGate(value, 10_000)) return block(['night sampler withheld']);
    return pass(value, ['dry night plan only — no ffmpeg exec or frame read; unmeasured stays unmeasured, never assumed dark, approval gate untouched']);
  }, 'night sampler corrupt (throwing input) — withheld');
}

export const BATCH89_OWNER_FIXES: string[] = [
  '1. src/lib/failureFloor: derive severity from the canonical guarantee map in validateFloorAudit and reject any audit whose severity/catastrophic arrays disagree (today a failing captions_present relabelled major enforces disclose-only, approvalBlocked false); in applyExportLoudnessToFloorRecord rebuild the record field-by-field instead of spreading it (guarantee/phone disclosure and extra fields survive today), bound renderedAt to a sane clock window (2999 accepted today) and true peak to a plausible band (-999 dBTP passes today).',
  '2. src/lib/apiClient: slug-validate and encodeURIComponent creatorId/jobId/uploadId as single path segments and allowlist same-origin API paths (traversal/query injection interpolated today); finite-bound timeoutMs/pollMs/maxWaitMs (pollMs 0 + maxWaitMs NaN polls forever today) and cap response bytes before text/JSON parse; rebuild error payloads/attempts field-by-field with count and ms caps instead of spreading extras/processEvents verbatim (500 attempts, ms 1e15 today); widen sensitiveApiText to folded non-Latin digits, spelled numbers, guarantee/clearance and control chars.',
  '3. src/lib/rapidListFormat: recompute layout inside lintRapidList instead of trusting a supplied fits flag, and screen cardLicence (a guarantee and all-rights-cleared phone licence lints passed today); take payoffLastDeclared from the caller, never hardcode it, and copy/screen handle/title/points/cardLaneNote into the record instead of sharing references verbatim; slug-validate the prompt handle (injection/phone interpolated today); never echo raw clamped numbers in normalize notes; bound title fit minFontPx/maxLines/width (1px and Infinity accepted today); fail closed on throwing getters.',
  '4. src/lib/nightSampler: bound measuredAt to a sane clock window in assemble and sanitize (2999 reads measured/pass today); require frame provenance for raw luminanceSamples, not only grids (64 provenance-free zeros read measured/pass today); require card hex/luminance evidence for a measured card_colour record and screen guarantee plus folded-digit phones in reason/disclosure; cap the scene list before mapping (100k scenes mapped despite the 24 cap today).',
];

export type Batch89QuotaLane = 'critique' | 'generation';
export interface Batch89QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch89QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch89QuotaLane[], licenceNote: string): Batch89QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH89_HUNT_QUALITY_SPECS: Batch89QualitySpec[] = [
  spec('fennec-ear-swivel-reveal', 'hook/creator material',
    ['critique'], 'creator-owned fennec footage; any stock licence verbatim, never cleared'),
  spec('okapi-stripe-step-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned okapi footage; any stock licence verbatim, never cleared'),
  spec('kakapo-boom-call-reveal', 'hook/saveability',
    ['critique'], 'creator-owned kakapo footage; any stock licence verbatim, never cleared'),
  spec('saiga-nose-lift-reveal', 'originality/retention',
    ['critique'], 'creator-owned saiga footage; any stock licence verbatim, never cleared'),
];
