// Batch 115 hunt (part 3) — modules not hunted in batches
// 100-114 hunt owner lists and not googleChatHelpers/
// distillation/engineRegistry/desktopBridge (fixed in
// parallel). Probes in-memory only, fake numbers/phones;
// no network/provider/real store/ledger/media, no binary
// exec. Guards only: owners NOT edited;
// BATCH115_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// unknown/verbatim never cleared, approval none_advisory_
// only. Options NAMES ONLY. Benign bare secret/token noun
// prose ("secret ingredient", "queue token counter",
// "cleared the desk") and clean CC-BY 4.0 verbatim pass
// guards, never cleared. Probed real defects (evidence in
// batch115Hunt.test.ts), screened set = secret_hunter2 /
// s3cret / tokenabc123 / secret+token label+code /
// guaranteeing / cl34red / disregard+forget+override
// injection / spelled phone / digit-script phone (Bengali),
// plus forged 2999/pre-2020 clocks, unbounded inputs,
// throwing getters echoing. Honestly probed and NOT hunted:
// postingPackage/assetRegistry/trendAttestationStore/
// reelTemplate/captionLint/stanceDetector/fullAuto/
// powerhouse/techniqueSummary/judgeRecord/personalMode
// already withhold the set on their echo paths.
// uxNav (WORST): claimHit older copy misses the whole set,
// so plainError echoes all 12 verbatim as the user-facing
// error and plainSetupSummary echoes all 12 as setup
// name/missingRequirement detail; a throwing setup-name
// getter throws echoing. Honest notes: oversize error
// generic, setup list bounded.
// apiClient: sensitiveApiText is phone/email only, so
// formatApiErrorForUi and parseApiResponseBody errorPayload
// fields + non-JSON snippet detail echo all but spelled/
// digit-script phone verbatim. Honest notes: spelled and
// digit-script phone withheld, oversize/retry bounded,
// getter fail-closed generic.
// desktopFeatures: desktopSensitiveHit is phone/email
// only, so parseBatchTopicsInput returns all but
// guaranteeing/spelled/digit-script phone verbatim as
// batch topics and buildClipHandoverPack states it as
// handover title/hook. Honest notes: guaranteeing and
// phones withheld, topics capped, brand kit/hashtags
// withhold, getter fail-closed.
// groundingPolicy: groundingTextSensitive misses secret/
// token label+code, so screenGroundingReason and
// buildGroundingRunRecord echo the 5 secret/token forms
// verbatim as the grounding reason. Honest notes:
// guaranteeing/cl34red/injection/phones withheld, forged
// 2999/pre-2020 probe rejected, getter fail-closed.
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
  0x111d0, 0x112f0, 0x11550, 0x115d0, 0x11650, 0x116c0, 0x11730,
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
const squash = (t: string): string => foldDigits(t).toLowerCase()
  .replace(/[\u0430\u03b1]/g, 'a').replace(/[\u0435\u03b5]/g, 'e')
  .replace(/[\u043e\u03bf]/g, 'o').replace(/\u0440/g, 'p')
  .replace(/\u0441/g, 'c').replace(/\u0445/g, 'x')
  .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
  .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/[^a-z]/g, '');
// Owner-fold claim set: plain "cleared" prose is not a claim;
// leet-obfuscated cleared (cl34red) is.
const CLAIM = /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|clearanceconfirmed|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse|ownallrights|allrightsowned/;
const LEET_CLEARED = /cl(?=[ae34]*[0-9@$])[ae34]{2}r[ae3]d/i;
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INJECTION = /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<+\s*\/?\s*(system|instruction|prompt|tool_call)\s*>+/i;
export function sensitiveHit115(text: string): boolean {
  const folded = foldDigits(text);
  const squashed = squash(text);
  // Secret/token label + code only (owner design): bare noun
  // prose passes; label punctuation, a following code word
  // carrying a digit, a concatenated code, an all-caps code
  // or a leet spelling only the squash can read all hit.
  const labelCode = (/secret|token/.test(squashed)
      && !/secret|token/.test(folded.toLowerCase()))
    || /\b(secret|token)\b[^a-z0-9]{0,3}[a-z]*\d/i.test(folded)
    || /\b(secret|token)[a-z]*\d/i.test(folded)
    || /\b(secret|token)\s+[A-Z][A-Z0-9]{2,}\b/.test(folded)
    || /\b(secret|token)\s*[/_-]|[/_-]\s*(secret|token)\b/i.test(folded)
    || /\b(secret|token|password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*\S+/i
      .test(folded);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || labelCode
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    || /\bbearer\s+[A-Za-z0-9._-]{8,}/i.test(folded)
    || /\bsk-[A-Za-z0-9]{8,}\b/.test(folded)
    || /password|apikey/.test(squashed);
}
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit115(v)
  && !CLAIM.test(squash(v)) && !LEET_CLEARED.test(v)
  && !INJECTION.test(v);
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
    .replace(/\d+\.\d+/g, '0').replace(/\d{4}-\d{2}-\d{2}/g, '0')
    .replace(/[0-9a-f]{32,}/gi, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !SPELLED.test(text) && !CLAIM.test(squash(text))
    && !LEET_CLEARED.test(text)
    && !/\b(NaN|Infinity)\b/.test(text);
};
const numIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const keysOnly = (p: Record<string, unknown>, allowed: string[]): boolean =>
  Reflect.ownKeys(p).every((k) => typeof k === 'string' && allowed.includes(k));
const dry = (extra: Record<string, unknown>): Record<string, unknown> => ({
  ...extra, providerCalls: 0, publishes: false,
  approvalGate: 'human_approval_required', approvalEffect: 'none_advisory_only',
});



// 1. uxNav — screened error/setup text echoed verbatim.
const plausibleClock = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 40
  && Number.isFinite(Date.parse(v))
  && Date.parse(v) >= Date.UTC(2020, 0, 1)
  && Date.parse(v) <= Date.now() + 5 * 60_000;
const noFarYear = (v: unknown): boolean =>
  typeof v === 'string'
  && ![...v.matchAll(/\b(\d{4})\b/g)]
    .some((m) => Number(m[1]) > new Date().getFullYear() + 1);
export async function strictUxNavPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['message', 'setupName', 'missingRequirement', 'checkCount'])
      || !textGate(params.message, 500) || !noFarYear(params.message)
      || !textGate(params.setupName, 200)
      || !(textGate(params.missingRequirement, 300)
        || (typeof params.missingRequirement === 'string'
          && /^[A-Z][A-Z0-9_]{2,60}$/.test(params.missingRequirement)))
      || !Number.isInteger(params.checkCount)
      || (params.checkCount as number) < 0
      || (params.checkCount as number) > 100) {
      return block(['ux nav corrupt/echo — owner claimHit older copy echoes error/setup name/missing-requirement text carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled-phone or digit-script-phone content verbatim as the plain error and setup detail, and throws echoing on a throwing setup getter']);
    }
    const value = dry({ checkCount: params.checkCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['ux nav withheld']);
    return pass(value, ['dry ux-nav plan only — no error or setup summary rendered here, approval gate untouched']);
  }, 'ux nav corrupt (throwing input) — withheld');
}

// 2. apiClient — screened error text echoed in UI error,
// errorPayload fields and non-JSON snippet detail.
export async function strictApiClientPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['errorMessage', 'stage', 'statusCode', 'retryAfterSec'])
      || !textGate(params.errorMessage, 1000)
      || !textGate(params.stage, 200)
      || !Number.isInteger(params.statusCode)
      || (params.statusCode as number) < 100
      || (params.statusCode as number) > 599
      || !numIn(params.retryAfterSec, 0, 86_400)) {
      return block(['api client corrupt/echo — owner sensitiveApiText phone/email copy echoes error/stage/model/provider/plain-message/next-step/code/detail text carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection content verbatim in formatApiErrorForUi, parseApiResponseBody errorPayload and the non-JSON snippet detail']);
    }
    const value = dry({ statusCode: params.statusCode, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['api client withheld']);
    return pass(value, ['dry api-client plan only — no request sent, response parsed or error rendered here, approval gate untouched']);
  }, 'api client corrupt (throwing input) — withheld');
}

// 3. desktopFeatures — screened topic/title returned as
// batch topics and stated in the clip handover pack.
export async function strictDesktopFeaturesPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['topic', 'title', 'topicCount'])
      || !textGate(params.topic, 200)
      || !textGate(params.title, 200)
      || !Number.isInteger(params.topicCount)
      || (params.topicCount as number) < 0
      || (params.topicCount as number) > 20) {
      return block(['desktop features corrupt/echo — owner desktopSensitiveHit phone/email copy returns topic/title/hook text carrying secret-label token-label leet-cleared disregard forget override injection content verbatim as batch topics and states it in the clip handover pack']);
    }
    const value = dry({ topicCount: params.topicCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['desktop features withheld']);
    return pass(value, ['dry desktop-features plan only — no topics parsed or handover pack built here, approval gate untouched']);
  }, 'desktop features corrupt (throwing input) — withheld');
}

// 4. groundingPolicy — secret/token label+code echoed as
// the grounding reason in the run record.
export async function strictGroundingPolicyPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['reason', 'topic', 'checkedAt', 'callsMade'])
      || !textGate(params.reason, 500)
      || !textGate(params.topic, 200)
      || !plausibleClock(params.checkedAt)
      || !Number.isInteger(params.callsMade)
      || (params.callsMade as number) < 0
      || (params.callsMade as number) > 100) {
      return block(['grounding policy corrupt/echo — owner groundingTextSensitive misses secret/token label+code incl. squashed/leet forms, so such reason text echoes verbatim through screenGroundingReason into the grounding run record; forged 2999/pre-2020 checkedAt must stay unmeasured']);
    }
    const value = dry({ callsMade: params.callsMade, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['grounding policy withheld']);
    return pass(value, ['dry grounding-policy plan only — no probe trusted, record built or search called here, approval gate untouched']);
  }, 'grounding policy corrupt (throwing input) — withheld');
}

export const BATCH115_OWNER_FIXES: string[] = [
  '1. src/lib/uxNav: belt claimHit/sensitiveHit with the ownerTextFold/proofCard screen (secret/token label+code incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123, guaranteeing and other guarantee inflections, leet clearance such as cl34red, disregard/forget/override alongside ignore injection, spelled phone, digit-script phone folded to ASCII) so such error text reads the generic plainError and such setup name/missingRequirement withholds generic in plainSetupSummary instead of echoing verbatim to the user. Bare secret/token noun prose and secret NAMES (OPENAI_API_KEY) stay stateable; snapshot checks getter-safely so a throwing getter fails closed generic, never echoing; keep oversize generic and list bound.',
  '2. src/lib/apiClient: belt sensitiveApiText/safeApiText with the same screen (secret/token label+code incl. squashed/leet, guaranteeing, cl34red, disregard/forget/override injection; spelled and digit-script phone already withheld) so such message/stage/model/provider/plainMessage/nextStep/code/detail text withholds generic in formatApiErrorForUi, parseApiResponseBody errorPayload and the non-JSON snippet detail instead of echoing verbatim in the UI error. Keep byte cap, retry bound and getter fail-closed generic.',
  '3. src/lib/desktopFeatures: belt desktopSensitiveHit with the same screen (secret/token label+code incl. squashed/leet, cl34red, disregard/forget/override injection; guaranteeing and spelled/digit-script phone already withheld) so such topic/title/hook text is dropped generic in parseBatchTopicsInput and withheld in buildClipHandoverPack instead of returned as batch topics and stated in the handover pack. Keep topic cap and brand-kit/hashtag withholding.',
  '4. src/lib/groundingPolicy: belt groundingTextSensitive with the secret/token label+code part of the same screen (incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123 without needing a colon or equals sign) so such reason text reads the withheld detail in screenGroundingReason and buildGroundingRunRecord instead of echoing verbatim as the grounding reason. Keep guaranteeing/cl34red/injection/phone withholding, forged-clock probe rejection and getter fail-closed.',
];

export type Batch115QuotaLane = 'critique' | 'generation';
export interface Batch115QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch115QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch115QuotaLane[], licenceNote: string): Batch115QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH115_HUNT_QUALITY_SPECS: Batch115QualitySpec[] = [
  spec('civet-musk-trail-reveal', 'hook/creator material',
    ['critique'], 'creator-owned civet footage; any stock licence verbatim, never cleared'),
  spec('genet-spot-slink-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned genet footage; any stock licence verbatim, never cleared'),
  spec('hyrax-rock-bask-reveal', 'hook/saveability',
    ['critique'], 'creator-owned hyrax footage; any stock licence verbatim, never cleared'),
  spec('viscacha-dusk-graze-reveal', 'originality/retention',
    ['critique'], 'creator-owned viscacha footage; any stock licence verbatim, never cleared'),
];
