// Batch 117 hunt (part 3) — modules not hunted in batches
// 100-116 hunt owner lists and not themeSystem/figmaUi/
// soundPlanAudit/repairAllocation (fixed in parallel).
// Probes in-memory only, fake numbers/phones; no network/
// provider/real store/ledger/media, no binary exec.
// Guards only: owners NOT edited; BATCH117_OWNER_FIXES
// ranks source fixes worst-first. Dry, fail-closed,
// providerCalls 0, publishes false, licence unknown/
// verbatim never cleared, approval none_advisory_only.
// Options NAMES ONLY. Benign bare secret/token noun prose
// ("secret ingredient", "queue token counter", "cleared
// the desk") and clean CC-BY 4.0 verbatim pass guards,
// never cleared. Probed real defects (evidence in
// batch117Hunt.test.ts), screened set = secret_hunter2 /
// s3cret / tokenabc123 / secret+token label+code /
// guaranteeing / cl34red / disregard+forget+override
// injection / spelled phone / digit-script phone
// (Bengali), plus forged 2999/pre-2020 clocks, unbounded
// inputs, throwing getters. studioUx included per the
// batch116 note (still echoes 9 of 12). Honestly probed
// and NOT hunted: postingPackage/personalMode licence
// echo/proofSlate/judgeRecord/specialists/allSpheres/
// assetRegistry/techniqueSummary/reelTemplate/
// humanVoice/stanceDetector did not echo the set on
// their screened paths (personalMode/fullAuto/
// llmResilience echoed only 4 label+code forms, weaker
// than the four hunted here; captionLint/editingEffects
// scene-text passthrough and studioUx groupProviders
// object passthrough are content carriage, not screened
// copy, and are not claimed).
// assetVerification (WORST): fieldTainted/assetIdTainted
// miss secret/token label+code, cl34red and disregard/
// forget/override injection, so buildSceneVisualRecord
// records 9 of 12 verbatim as licence/author and 11 of
// 12 as assetId (incl. spelled/digit-script phone), stamps verifiedAt, and summarizeVerification
// reads allOk. Honest notes: guaranteeing/spelled/
// digit-script licence withheld, forged 2999/1999
// checkedAt refused, getter fail-closed.
// studioUx: sensitiveHit/studioClaimHit miss secret/token
// label+code, cl34red and injection, so approval
// reasons/fixes, pacing source label and style-card
// source label echo 9 of 12. Honest notes: guaranteeing/
// spelled/digit-script phone withheld, forged pacing
// degrades to disclosed default, getter blocked generic.
// failureFloor: hook screen misses secret/token
// label+code and cl34red, so auditFailureFloor/
// auditHookScene1Binding carry 6 of 12 verbatim as the
// fallback hook-card hookText. Honest notes:
// guaranteeing/injection/phones withheld, floorMet stays
// false, getter scenes fail closed with no echo.
// rapidListFormat: rapidTextUnsafe misses guaranteeing,
// cl34red and disregard/forget/override injection, so
// rapidListScriptViolations quotes 5 of 12 verbatim in
// the hook-title violation (4 as a spoken line). Honest
// notes: secret/token forms and phones are not quoted
// on the probed paths, forged config clamps disclosed,
// getter hook withheld generic.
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
  0x111d0, 0x112f0, 0x11650, 0x116d0, 0x11650, 0x116c0, 0x11730,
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
export function sensitiveHit117(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit117(v)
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

const plausibleClock = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 40
  && Number.isFinite(Date.parse(v))
  && Date.parse(v) >= Date.UTC(2020, 0, 1)
  && Date.parse(v) <= Date.now() + 366 * 86400_000;

// 1. assetVerification — screened licence/author/assetId
// recorded verbatim and stamped verified, allOk.
export async function strictAssetVerificationPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['licence', 'author', 'assetId', 'checkedAt', 'bytes', 'sceneIndex'])
      || !textGate(params.licence, 500)
      || !textGate(params.author, 200)
      || !textGate(params.assetId, 200)
      || !plausibleClock(params.checkedAt)
      || !Number.isInteger(params.bytes)
      || (params.bytes as number) < 0
      || (params.bytes as number) > 100_000_000
      || !Number.isInteger(params.sceneIndex)
      || (params.sceneIndex as number) < 0
      || (params.sceneIndex as number) > 1000) {
      return block(['asset verification corrupt/echo — owner fieldTainted/assetIdTainted miss secret-label token-label leet-cleared disregard forget override injection content, so buildSceneVisualRecord records it verbatim as licence/author/assetId, stamps verifiedAt and summarizeVerification reads allOk; forged 2999/pre-2020 checkedAt must stay refused, licence verbatim never cleared']);
    }
    const value = dry({ bytes: params.bytes, sceneIndex: params.sceneIndex, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['asset verification withheld']);
    return pass(value, ['dry asset-verification plan only — no scene visual record built or verified here, approval gate untouched']);
  }, 'asset verification corrupt (throwing input) — withheld');
}

// 2. studioUx — screened approval reasons/fixes, pacing
// and style-card source labels echoed.
export async function strictStudioUxPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['reason', 'fix', 'sourceLabel', 'pacingSeconds'])
      || !textGate(params.reason, 500)
      || !textGate(params.fix, 500)
      || !textGate(params.sourceLabel, 200)
      || !numIn(params.pacingSeconds, 1.5, 8.5)) {
      return block(['studio ux corrupt/echo — owner sensitiveHit/studioClaimHit miss secret-label token-label leet-cleared disregard forget override injection content, so describeApprovalState reasons/fixes, resolveEffectivePacing source label and styleCard source label echo it verbatim']);
    }
    const value = dry({ pacingSeconds: params.pacingSeconds, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['studio ux withheld']);
    return pass(value, ['dry studio-ux plan only — no approval state, pacing or style card rendered here, approval gate untouched']);
  }, 'studio ux corrupt (throwing input) — withheld');
}

// 3. failureFloor — screened hook carried verbatim as
// the fallback hook-card hookText.
export async function strictFailureFloorPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hook', 'durationSec', 'sceneCount'])
      || !textGate(params.hook, 300)
      || !numIn(params.durationSec, 0, 600)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 0
      || (params.sceneCount as number) > 1000) {
      return block(['failure floor corrupt/echo — owner hook screen misses secret-label token-label leet-cleared content, so auditFailureFloor/auditHookScene1Binding carry it verbatim as the fallback hook-card hookText']);
    }
    const value = dry({ durationSec: params.durationSec, sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['failure floor withheld']);
    return pass(value, ['dry failure-floor plan only — no floor audit or hook binding judged here, approval gate untouched']);
  }, 'failure floor corrupt (throwing input) — withheld');
}

// 4. rapidListFormat — guaranteeing/cl34red/injection
// hook quoted verbatim in script violations.
export async function strictRapidListFormatPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hook', 'spokenLine', 'pointCount', 'perPointSec'])
      || !textGate(params.hook, 300)
      || !textGate(params.spokenLine, 300)
      || !Number.isInteger(params.pointCount)
      || (params.pointCount as number) < 5
      || (params.pointCount as number) > 12
      || !numIn(params.perPointSec, 1.2, 1.6)) {
      return block(['rapid list format corrupt/echo — owner rapidTextUnsafe misses guaranteeing leet-cleared disregard forget override injection content, so rapidListScriptViolations quotes it verbatim in hook-title and spoken-line violations']);
    }
    const value = dry({ pointCount: params.pointCount, perPointSec: params.perPointSec, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['rapid list format withheld']);
    return pass(value, ['dry rapid-list plan only — no script violations judged or layout planned here, approval gate untouched']);
  }, 'rapid list format corrupt (throwing input) — withheld');
}

export const BATCH117_OWNER_FIXES: string[] = [
  '1. src/lib/assetVerification: belt fieldTainted/assetIdTainted with the ownerTextFold/proofCard screen (secret/token label+code incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123, leet clearance such as cl34red, disregard/forget/override alongside ignore injection; spelled and digit-script phone already withheld in licence/author and must also withhold in assetId) so such licence/author/assetId text fails sceneVisualRecordProblems generic, is withheld in buildSceneVisualRecord, never stamps verifiedAt and never reads allOk in summarizeVerification. Bare secret/token noun prose and clean CC-BY 4.0 stay verbatim, never cleared; keep forged-clock refusal and getter fail-closed.',
  '2. src/lib/studioUx: belt sensitiveHit/studioClaimHit/textGate with the same screen (secret/token label+code incl. squashed/leet, cl34red, disregard/forget/override injection; guaranteeing/spelled/digit-script phone already withheld) so such critique reason/fix, pacing source-label and style-card source-label text withholds generic in describeApprovalState, resolveEffectivePacing and styleCard instead of echoing verbatim in approval reasons/fixes. Keep forged-pacing disclosed default, approval gate untouched and getter blocked generic.',
  '3. src/lib/failureFloor: belt the hook screen with the secret/token label+code and cl34red part of the same screen (incl. squashed/leet forms without needing a colon or equals sign) so such hook text withholds generic in auditFailureFloor/auditHookScene1Binding instead of being carried verbatim as the fallback hook-card hookText. Keep guaranteeing/injection/phone withholding, floorMet false on corrupt input and getter fail-closed.',
  '4. src/lib/rapidListFormat: belt rapidTextUnsafe with the guaranteeing, cl34red and disregard/forget/override injection part of the same screen (guarantee inflections incl. guaranteeing, leet clearance, override alongside ignore) so such hook/spoken-line text withholds generic in rapidListScriptViolations instead of being quoted verbatim in hook-title and spoken-line violations. Keep secret/token/phone non-quoting, forged-config disclosed clamping and getter withheld generic.',
];

export type Batch117QuotaLane = 'critique' | 'generation';
export interface Batch117QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch117QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch117QuotaLane[], licenceNote: string): Batch117QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH117_HUNT_QUALITY_SPECS: Batch117QualitySpec[] = [
  spec('quenda-forest-forage-reveal', 'hook/creator material',
    ['critique'], 'creator-owned quenda footage; any stock licence verbatim, never cleared'),
  spec('malleefowl-mound-turn-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned malleefowl footage; any stock licence verbatim, never cleared'),
  spec('lyrebird-tail-fan-reveal', 'hook/saveability',
    ['critique'], 'creator-owned lyrebird footage; any stock licence verbatim, never cleared'),
  spec('honey-possum-blossom-lick-reveal', 'originality/retention',
    ['critique'], 'creator-owned honey possum footage; any stock licence verbatim, never cleared'),
];
