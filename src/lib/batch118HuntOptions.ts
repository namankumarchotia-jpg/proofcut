// Batch 118 hunt (part 3) — modules not in batches
// 100-117 hunt owner lists and not assetVerification/
// studioUx/failureFloor/rapidListFormat (fixed in
// parallel). Honest history: all four are RE-hunts from a
// genuinely new angle (the screened-set delta below),
// last hunted in the batch64-74 era per owner comments /
// IMPLEMENTATION_RAPID_LIST hunt sections; none is
// claimed never-hunted. Probes in-memory only, fake
// numbers/phones; no network/provider/real store/ledger/
// media, no binary exec. No hunted path takes a clock,
// so forged 2999/pre-2020 clocks had no surface here;
// forged 2999 numerics and unbounded inputs were probed.
// Guards only: owners NOT edited; BATCH118_OWNER_FIXES
// ranks source fixes worst-first. Dry, fail-closed,
// providerCalls 0, publishes false, licence unknown/
// verbatim never cleared, approval none_advisory_only.
// Options NAMES ONLY. Benign bare secret/token noun prose
// ("secret ingredient", "queue token counter", "cleared
// the desk") and clean CC-BY 4.0 verbatim pass guards,
// never cleared. Probed real defects (evidence in
// batch118Hunt.test.ts), screened set = secret_hunter2 /
// s3cret / tokenabc123 / secret+token label+code /
// guaranteeing / cl34red / disregard+forget+override
// injection / spelled phone / digit-script phone
// (Bengali), plus unbounded inputs and throwing getters.
// Honestly probed and NOT hunted: modesPipeline echoes
// only 7 of 12 (secret/token label+code, cl34red,
// override; guaranteeing/disregard/forget/phones
// withheld), weaker than the four here; powerhouse
// parseInstructions, autoTheme suggestAutoTheme topic
// and timelineEditor hookVariants echoed 0 of 12 on
// their screened paths.
// reviewFixRound2 (WORST): cleanText/sensitiveHit miss
// the whole screened set, so exportQaGate blocked
// reasons echo 12 of 12 as check label/measuredValue
// and assetRightsGate echoes 12 of 12 as asset title;
// throwing label/title getters escape both gates.
// Honest notes: approvalLicenceGate ok:false for all
// 12, licence text itself not echoed on the probed
// non-commercial path, unbounded check list refused.
// v13Review: claimHit/sensitiveHit miss the whole set,
// so preRunCost provider label and receiptRows
// provider/repairs echo 12 of 12; throwing provider/
// repairs getters escape. Honest notes: licenceStateFrom
// reads 'check' (never 'recorded') for all 12 and clean
// CC-BY 4.0 reads 'recorded'.
// hookVisualMatch: hookTextSensitive/hookTextUnsafeClaim
// miss secret/token label+code, cl34red, disregard/
// forget/override injection and spelled phone, so
// buildHookCardPlan/decideHookVisualMatch carry 10 of
// 12 verbatim as card hookText/reason/stakeLine; a
// throwing stakeLine/hookText getter escapes. Honest
// notes: guaranteeing and Bengali digit-script phone
// withheld, unbounded hook withheld.
// editRecipeTechniques: editTextSafe misses secret/token
// label+code, guaranteeing, cl34red and disregard/
// forget/override injection, so buildSceneEditPlan
// title and buildEditRecipeTechniques learned-style
// evidence source record 10 of 12 verbatim. Honest
// notes: spelled/Bengali phones withheld, throwing
// getters and unbounded scene lists fail closed.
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
export function sensitiveHit118(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit118(v)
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

// 1. reviewFixRound2 — screened QA label/measuredValue
// and asset title echoed in blocked reasons; getter throws.
export async function strictReviewFixPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['label', 'measuredValue', 'title', 'checkCount'])
      || !textGate(params.label, 200)
      || !textGate(params.measuredValue, 500)
      || !textGate(params.title, 300)
      || !Number.isInteger(params.checkCount)
      || (params.checkCount as number) < 1
      || (params.checkCount as number) > 100) {
      return block(['review fix corrupt/echo — owner cleanText/sensitiveHit miss secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled and digit-script phone content, so exportQaGate and assetRightsGate echo it verbatim in blocked reasons and throwing getters escape both gates; licence verbatim never cleared']);
    }
    const value = dry({ checkCount: params.checkCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['review fix withheld']);
    return pass(value, ['dry review-fix plan only — no export QA or asset-rights gate judged here, approval gate untouched']);
  }, 'review fix corrupt (throwing input) — withheld');
}

// 2. v13Review — screened provider/repair text echoed
// in pre-run cost and receipt rows; getter throws.
export async function strictV13ReviewPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['provider', 'repair', 'licence', 'estimatedUsd', 'capUsd'])
      || !textGate(params.provider, 200)
      || !textGate(params.repair, 300)
      || !textGate(params.licence, 1000)
      || !numIn(params.estimatedUsd, 0, 10_000)
      || !numIn(params.capUsd, 0.01, 100_000)) {
      return block(['v13 review corrupt/echo — owner claimHit/sensitiveHit miss secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled and digit-script phone content, so preRunCost and receiptRows echo it verbatim as provider/repairs and throwing getters escape; licence verbatim never cleared']);
    }
    const value = dry({ estimatedUsd: params.estimatedUsd, capUsd: params.capUsd, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['v13 review withheld']);
    return pass(value, ['dry v13-review plan only — no pre-run cost or receipt rendered here, approval gate untouched']);
  }, 'v13 review corrupt (throwing input) — withheld');
}

// 3. hookVisualMatch — screened hook/reason/stakeLine
// carried verbatim on the scene-1 hook card; getter throws.
export async function strictHookVisualMatchPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hook', 'reason', 'stakeLine', 'relevance'])
      || !textGate(params.hook, 1000)
      || !textGate(params.reason, 500)
      || !textGate(params.stakeLine, 1000)
      || !numIn(params.relevance, 0, 1)) {
      return block(['hook visual match corrupt/echo — owner hookTextSensitive/hookTextUnsafeClaim miss secret-label token-label leet-cleared disregard forget override injection and spelled phone content, so buildHookCardPlan/decideHookVisualMatch carry it verbatim as card hookText/reason/stakeLine and throwing getters escape']);
    }
    const value = dry({ relevance: params.relevance, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['hook visual match withheld']);
    return pass(value, ['dry hook-visual plan only — no hook card planned or footage decided here, approval gate untouched']);
  }, 'hook visual match corrupt (throwing input) — withheld');
}

// 4. editRecipeTechniques — screened plan title and
// learned-style evidence source recorded verbatim.
export async function strictEditRecipePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['title', 'sourceLabel', 'sceneCount', 'perSceneSec', 'sampleSize'])
      || !textGate(params.title, 200)
      || !textGate(params.sourceLabel, 500)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1
      || (params.sceneCount as number) > 30
      || !numIn(params.perSceneSec, 0.1, 60)
      || !Number.isInteger(params.sampleSize)
      || (params.sampleSize as number) < 1
      || (params.sampleSize as number) > 10_000) {
      return block(['edit recipe corrupt/echo — owner editTextSafe misses secret-label token-label guaranteeing leet-cleared disregard forget override injection content, so buildSceneEditPlan records it verbatim as plan title and buildEditRecipeTechniques records it in learned-style evidence source']);
    }
    const value = dry({ sceneCount: params.sceneCount, perSceneSec: params.perSceneSec, sampleSize: params.sampleSize, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['edit recipe withheld']);
    return pass(value, ['dry edit-recipe plan only — no scene edit plan or technique evidence recorded here, approval gate untouched']);
  }, 'edit recipe corrupt (throwing input) — withheld');
}

export const BATCH118_OWNER_FIXES: string[] = [
  '1. src/lib/reviewFixRound2: belt cleanText/sensitiveHit with the ownerTextFold/proofCard screen (secret/token label+code incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123, guaranteeing, leet clearance such as cl34red, disregard/forget/override alongside ignore injection, spelled and Bengali digit-script phone) so such QA label/measuredValue and asset title text withholds generic in exportQaGate/assetRightsGate blocked reasons instead of echoing verbatim, and wrap both gates so throwing getters fail closed generic instead of escaping. Bare secret/token noun prose and clean CC-BY 4.0 stay verbatim, never cleared; keep approvalLicenceGate refusing all screened licence notes and the unbounded-check refusal.',
  '2. src/lib/v13Review: belt claimHit/sensitiveHit with the same screen (secret/token label+code incl. squashed/leet, guaranteeing, cl34red, disregard/forget/override injection, spelled and digit-script phone) so such provider/repair text withholds generic in preRunCost and receiptRows instead of echoing verbatim, and wrap both so throwing getters fail closed generic. Keep licenceStateFrom reading check (never recorded) for screened licence text and clean CC-BY 4.0 verbatim, never cleared.',
  '3. src/lib/hookVisualMatch: belt hookTextSensitive/hookTextUnsafeClaim with the secret/token label+code, cl34red, disregard/forget/override injection and spelled-phone part of the same screen (incl. squashed/leet forms without needing a colon or equals sign) so such hook/reason/stakeLine text withholds generic in buildHookCardPlan/decideHookVisualMatch instead of riding verbatim on the scene-1 hook card, and wrap both so throwing getters fail closed generic. Keep guaranteeing/Bengali-phone withholding and the unbounded-hook refusal.',
  '4. src/lib/editRecipeTechniques: belt editTextSafe with the secret/token label+code, guaranteeing, cl34red and disregard/forget/override injection part of the same screen so such title/source-label text withholds generic in buildSceneEditPlan and buildEditRecipeTechniques evidence instead of being recorded verbatim as plan title and learned-style evidence source. Keep spelled/Bengali-phone withholding, getter fail-closed and unbounded-scene refusal.',
];

export type Batch118QuotaLane = 'critique' | 'generation';
export interface Batch118QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch118QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch118QuotaLane[], licenceNote: string): Batch118QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH118_HUNT_QUALITY_SPECS: Batch118QualitySpec[] = [
  spec('numbat-termite-snuffle-reveal', 'hook/creator material',
    ['critique'], 'creator-owned numbat footage; any stock licence verbatim, never cleared'),
  spec('quoll-spot-dart-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned quoll footage; any stock licence verbatim, never cleared'),
  spec('sugar-glider-membrane-spread-reveal', 'hook/saveability',
    ['critique'], 'creator-owned sugar glider footage; any stock licence verbatim, never cleared'),
  spec('thorny-devil-scale-flare-reveal', 'originality/retention',
    ['critique'], 'creator-owned thorny devil footage; any stock licence verbatim, never cleared'),
];
