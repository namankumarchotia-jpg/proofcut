// Batch 91 hunt (part 3) — fresh modules not hunted in recent
// batches (checked IMPLEMENTATION_RAPID_LIST hunt sections +
// batch76-90 hunt files: src/lib/costCalculator,
// src/lib/assetRegistry, src/lib/mediaSourcing and
// src/lib/composerHandoff appear in none of them as hunted
// owners; residual defects after their batch40-61 hardening).
// Probes in-memory only, fake numbers/phones; no network/
// provider/real store/ledger/media, no binary exec by the
// guard. Guards only: owners NOT edited; BATCH91_OWNER_FIXES
// ranks source fixes worst-first. Dry, fail-closed,
// providerCalls 0, publishes false, licence verbatim,
// approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch91Hunt.test.ts):
// costCalculator computeSpendTotals trusts a caller now in
// 2999 and reads $0 today/month over real spend (caps then
// allow), counts the same instant differently by UTC-offset
// spelling (string-prefix periods), checkCostLimits allows
// any spend when all three caps are 0 and allows a projected
// total over cap after 6-decimal rounding, its corrupt-field
// reason String()-echoes a guarantee/phone toString and
// getters throw echoing; sumCostBreakdown reads an empty or
// forged failed-$0 breakdown as exact $0 isLowerBound false;
// calculateStageCost prices gemini-3.5-flash via openrouter
// at the Gemini card status ok (provider unbound) and keeps
// a leet-guarantee spelled-phone errorMessage verbatim.
// assetRegistry registers a spelled-phone CC BY credit and a
// mathematical-digit phone title as commercialAllowed true
// (credit/title echoed, flags [] for the title), drops the
// second of two same-id differing-identity assets from
// entries entirely (an NC twin vanishes from the audit),
// identityHash collides across \\u0000 field boundaries and
// ignores title/commercialAllowed swaps, a 5k-char title
// is kept unbounded, and getters throw echoing.
// mediaSourcing isVideoMediaUrl reads true for javascript:,
// file:///etc/passwd.mp4, ../../ traversal, a mime label
// with no URL, and a Bengali-digit phone URL; spelled-phone
// text survives into stock-search keywords and the
// provenance line, Bengali-phone source and leet-guarantee
// rights-clear source echo verbatim, normalizeLicenceLabel
// invents 'CC0 999.999 (Public Domain)' from a forged
// version, and ducking getters throw echoing.
// composerHandoff normalizeComposerTopic passes guarantee +
// all-rights-cleared, spelled-phone, mathematical-digit
// phone, leet-guarantee rights-clear and NUL/BEL control
// topics verbatim into generation, mergeHeldTopicIntoWorkflow
// spreads unexamined extra runSettings fields (a guarantee/
// phone secret rides along), and getters throw echoing.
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
  0x16ac0, 0x16b50, 0x1d7ce, 0x1d7d8, 0x1d7e2, 0x1d7ec, 0x1d7f6,
  0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
export function sensitiveHit91(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text);
}
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed|gu[a4]r[a4]ntee/i;
const CLEARANCE = /\b(all[-\s]rights[-\s]cleared|rights[-\s]cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit91(v)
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
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && numIn(v, lo, hi);
const CLOCK_MIN = Date.UTC(2020, 0, 1);
const clockOk = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)
  && v >= CLOCK_MIN && v <= Date.now() + 5 * 60_000;
const keysOnly = (p: Record<string, unknown>, allowed: string[]): boolean =>
  Object.keys(p).every((k) => allowed.includes(k));
const dry = (extra: Record<string, unknown>): Record<string, unknown> => ({
  ...extra, providerCalls: 0, publishes: false,
  approvalGate: 'human_approval_required', approvalEffect: 'none_advisory_only',
});
const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
const httpsClean = (v: unknown): v is string => {
  if (typeof v !== 'string' || v.length > 500 || INVISIBLE.test(v)
    || sensitiveHit91(v) || GUARANTEE.test(v) || CLEARANCE.test(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password
      && ![...u.searchParams.keys()].some((k) =>
        /^(key|api[_-]?key|token|secret|sig|signature|auth|phone)$/i.test(k));
  } catch { return false; }
};

// 1. costCalculator — 2999 now reads $0 spend; all-zero caps
// allow anything; empty/forged sums read exact $0.
export async function strictCostQuotaPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['nowMs', 'spentTodayUsd', 'spentThisMonthUsd',
        'currentRunSpentUsd', 'estimatedNextStepUsd', 'maxPerReelUsd',
        'maxDailyUsd', 'maxMonthlyUsd', 'stageCount',
        'providerModelBound', 'disclosure'])
      || !clockOk(params.nowMs)
      || !numIn(params.spentTodayUsd, 0, 1_000_000)
      || !numIn(params.spentThisMonthUsd, 0, 1_000_000)
      || !numIn(params.currentRunSpentUsd, 0, 1_000_000)
      || !numIn(params.estimatedNextStepUsd, 0, 10_000)
      || !numIn(params.maxPerReelUsd, 0.000001, 10_000)
      || !numIn(params.maxDailyUsd, 0.000001, 10_000)
      || !numIn(params.maxMonthlyUsd, 0.000001, 10_000)
      || (params.spentThisMonthUsd as number)
        < (params.spentTodayUsd as number)
      || (params.spentTodayUsd as number)
        < (params.currentRunSpentUsd as number)
      || (params.currentRunSpentUsd as number)
        + (params.estimatedNextStepUsd as number)
        > (params.maxPerReelUsd as number)
      || (params.spentTodayUsd as number)
        + (params.estimatedNextStepUsd as number)
        > (params.maxDailyUsd as number)
      || (params.spentThisMonthUsd as number)
        + (params.estimatedNextStepUsd as number)
        > (params.maxMonthlyUsd as number)
      || !intIn(params.stageCount, 1, 1000)
      || params.providerModelBound !== true
      || !textGate(params.disclosure, 1000)) {
      return block(['cost quota corrupt/clock/echo — owner reads $0 spend under a 2999 caller clock, counts one instant differently by offset spelling, allows any spend with all caps 0 and over-cap after rounding, String()-echoes guarantee/phone corrupt values, reads empty/forged-failed sums as exact $0, and prices a model on the wrong provider card status ok']);
    }
    const value = dry({
      stageCount: params.stageCount, licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['cost quota withheld']);
    return pass(value, ['dry cost-quota plan only — no spend authorised or recorded, approval gate untouched']);
  }, 'cost quota corrupt (throwing input) — withheld');
}

// 2. assetRegistry — spelled/math phone commercial-allowed;
// differing-identity twin dropped; hash boundary collision.
export async function strictAssetRegistryPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['assetId', 'title', 'licence',
        'licenceUnknown', 'commercialAllowed', 'creatorCredit',
        'sourceUrl', 'assetCount', 'duplicateIdentityCount',
        'hashBindsTitleAndCommercial'])
      || typeof params.assetId !== 'string' || !SLUG.test(params.assetId)
      || !textGate(params.title, 300)
      || !textGate(params.licence, 200)
      || typeof params.licenceUnknown !== 'boolean'
      || typeof params.commercialAllowed !== 'boolean'
      || (params.licenceUnknown && params.commercialAllowed)
      || !(params.creatorCredit === null
        || textGate(params.creatorCredit, 200))
      || !(params.sourceUrl === null || httpsClean(params.sourceUrl))
      || !intIn(params.assetCount, 1, 100)
      || params.duplicateIdentityCount !== 0
      || params.hashBindsTitleAndCommercial !== true) {
      return block(['asset registry corrupt/echo — owner registers spelled-phone credit and mathematical-digit phone title as commercialAllowed true with the text echoed, drops a differing-identity same-id asset from entries entirely, collides identityHash across field boundaries while ignoring title/commercial swaps, keeps overlong titles unbounded, and throws echoing getters']);
    }
    const value = dry({
      assetCount: params.assetCount, licence: params.licence,
      licenceUnknown: params.licenceUnknown,
    });
    if (!outGate(value, 10_000)) return block(['asset registry withheld']);
    return pass(value, ['dry asset-registry plan only — licence verbatim, never cleared, approval gate untouched']);
  }, 'asset registry corrupt (throwing input) — withheld');
}

// 3. mediaSourcing — javascript/file/traversal/mime-only
// reads video; spelled/Bengali/leet provenance echoes.
export async function strictMediaSourcingPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['mediaUrl', 'mimeType', 'licence',
        'licenceVersion', 'source', 'creatorCredit', 'keywords'])
      || !httpsClean(params.mediaUrl)
      || !/\.(mp4|webm|mov|m4v)$/i.test(
        (params.mediaUrl as string).split(/[?#]/)[0])
      || !['video/mp4', 'video/webm', 'video/quicktime',
        'video/x-m4v'].includes(params.mimeType as string)
      || !textGate(params.licence, 200)
      || !(params.licenceVersion === null
        || (typeof params.licenceVersion === 'string'
          && /^[0-4](\.\d)?$/.test(params.licenceVersion)))
      || !textGate(params.source, 200)
      || !(params.creatorCredit === null
        || textGate(params.creatorCredit, 200))
      || !textGate(params.keywords, 120)) {
      return block(['media sourcing corrupt/echo — owner reads javascript:, file:///etc/passwd.mp4, traversal, mime-only and Bengali-phone URLs as video, leaks spelled phones into search keywords and provenance, echoes Bengali-phone and leet-guarantee rights-clear sources, invents a CC0 999.999 public-domain label, and throws echoing getters']);
    }
    const value = dry({
      mimeType: params.mimeType, licence: params.licence,
    });
    if (!outGate(value, 10_000)) return block(['media sourcing withheld']);
    return pass(value, ['dry media-sourcing plan only — no media fetched, licence verbatim, never cleared, approval gate untouched']);
  }, 'media sourcing corrupt (throwing input) — withheld');
}

// 4. composerHandoff — guarantee/clearance/spelled/math/
// control topic passes verbatim; merge spreads extras.
export async function strictComposerTopicPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['topic', 'heldTopicWins',
        'extraRunSettingsFieldCount'])
      || !textGate(params.topic, 240)
      || params.heldTopicWins !== true
      || params.extraRunSettingsFieldCount !== 0) {
      return block(['composer topic corrupt/echo — owner passes guarantee all-rights-cleared, spelled-phone, mathematical-digit phone, leet-guarantee rights-clear and control-character topics verbatim into generation, spreads unexamined extra runSettings fields along, and throws echoing getters']);
    }
    const value = dry({
      topicChars: (params.topic as string).length,
      licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['composer topic withheld']);
    return pass(value, ['dry composer-topic plan only — no generation started, approval gate untouched']);
  }, 'composer topic corrupt (throwing input) — withheld');
}

export const BATCH91_OWNER_FIXES: string[] = [
  '1. src/lib/costCalculator: bound computeSpendTotals now to a sane clock (a 2999 caller now reads $0 today/month over real spend today, so caps allow) and assign periods by instant in one declared timezone instead of string prefix (the same instant counts today or not by offset spelling today); make all-zero caps an explicit disclosed disabled state checkCostLimits cannot silently allow past, compare unrounded projections to caps (over-cap by sub-micro rounding allows today), and never String()-echo corrupt values or throw on getters in the reason; make sumCostBreakdown read empty and failed/unknown-rate $0 stages as unmeasured lower bound, not exact $0; bind rate cards to provider+model (gemini-3.5-flash via openrouter prices at the Gemini card status ok today) and screen spelled/leet guarantee-phone errorMessage text.',
  '2. src/lib/assetRegistry: widen sensitive screening to spelled and mathematical-digit phones (a spelled-phone CC BY credit and a mathematical-digit phone title register commercialAllowed true, echoed, today); keep both differing-identity same-id assets on the record flagged instead of dropping the second from entries (an NC twin vanishes from the audit today); length-prefix identityHash fields and bind title/commercialAllowed (boundary-shift collisions and swaps hash identically today); bound title/credit/registry size and fail closed on getters instead of echoing throws.',
  '3. src/lib/mediaSourcing: scheme-allowlist isVideoMediaUrl to clean https with a real URL required (javascript:, file:///etc/passwd.mp4, ../../ traversal, mime-only and Bengali-phone URLs all read video today); fold spelled/Bengali/mathematical digits and leet guarantee/rights-clear in keyword extraction and provenance fields (spelled phones reach stock-search keywords and the provenance line today); bound licence versions to real CC versions instead of inventing CC0 999.999 (Public Domain); fail closed on getters in resolveArrangeDuckEnvelopeGain.',
  '4. src/lib/composerHandoff: screen guarantee/clearance (incl. leet/rights-clear), spelled and mathematical-digit phones and control characters in normalizeComposerTopic (all pass verbatim into generation today); rebuild merged runSettings field-by-field instead of spreading unexamined extras (a guarantee/phone secret field rides along today); fail closed on getters instead of echoing throws.',
];

export type Batch91QuotaLane = 'critique' | 'generation';
export interface Batch91QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch91QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch91QuotaLane[], licenceNote: string): Batch91QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH91_HUNT_QUALITY_SPECS: Batch91QualitySpec[] = [
  spec('quokka-grin-hop-reveal', 'hook/creator material',
    ['critique'], 'creator-owned quokka footage; any stock licence verbatim, never cleared'),
  spec('pangolin-scale-curl-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned pangolin footage; any stock licence verbatim, never cleared'),
  spec('narwhal-tusk-spiral-reveal', 'hook/saveability',
    ['critique'], 'creator-owned narwhal footage; any stock licence verbatim, never cleared'),
  spec('echidna-spine-shuffle-reveal', 'originality/retention',
    ['critique'], 'creator-owned echidna footage; any stock licence verbatim, never cleared'),
];
