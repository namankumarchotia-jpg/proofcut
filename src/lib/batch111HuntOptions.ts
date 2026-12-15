// Batch 111 hunt (part C) — fresh modules never hunted
// before (checked batch*Hunt.test.ts imports; none of the
// batches 103-110 avoid-list touched; no src/lib batch111
// files existed at hunt start). Probes in-memory only, fake
// numbers/phones; no network/provider/real store/ledger/
// media, no binary exec. Guards only: owners NOT edited;
// BATCH111_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// unknown/verbatim never cleared, approval none_advisory_
// only. Options NAMES ONLY. Benign bare secret/token noun
// prose ("secret ingredient", "queue token counter",
// "cleared the desk") passes guards, matching owner design.
// Probed real defects (evidence in batch111Hunt.test.ts),
// screened set = secret_hunter2 / s3cret / tokenabc123 /
// secret+token label+code / guaranteeing / cl34red /
// disregard+forget+override injection / spelled phone /
// digit-script phone (Bengali):
// uploadReel (WORST): evaluateUploadCopy lintPassed TRUE
// with the whole set as hook (approval unlocks via
// decideUploadReel), recomputeUploadReelLint echoes hook +
// post-caption lint issues verbatim, decideUploadReel
// echoes unknown status verbatim, 5000 post-caption issues
// echoed unbounded, getters throw echoing. Honest note:
// buildUploadHook withholds the whole set (generic hook).
// editPlan: editPlanTextUnsafe false for all but the
// digit-script phone, so a screened title validates with
// zero errors, is quoted verbatim by canonicalEditPlan,
// binds an editPlanFingerprint and compiles steps;
// validateEditPlan getter throws echoing. Honest notes:
// digit-script phone IS unsafe/blocked, canonical getter
// read is withheld null.
// runAssetReferences: screened ids are accepted as direct
// references, creator-owned material and trusted claimed
// creator ids (selectUsedMaterialsForRun selects them).
// Honest notes: getter-safe and bounded already, ASCII
// phone-like ids refused.
// goldenSet: buildAgreementReport echoes all but
// guaranteeing verbatim in the report basis and mints the
// agreement report; a throwing case getter echoes out of
// it. Honest notes: guaranteeing basis IS refused,
// evaluateGoldenCase withholds forged/getter cases.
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
export function sensitiveHit111(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit111(v)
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


// 1. uploadReel — screened hook lint-passes toward
// approval; hook/issues/status echoed verbatim.
export async function strictUploadReelPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hook', 'caption', 'voiceover', 'postCaptionIssue', 'status', 'action', 'sceneCount'])
      || !textGate(params.hook, 200)
      || !textGate(params.caption, 500)
      || !textGate(params.voiceover, 500)
      || !textGate(params.postCaptionIssue, 500)
      || (params.status !== 'pending_approval' && params.status !== 'approved'
        && params.status !== 'rework_requested' && params.status !== 'rejected')
      || (params.action !== 'approve' && params.action !== 'rework'
        && params.action !== 'reject')
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1
      || (params.sceneCount as number) > 40) {
      return block(['upload reel corrupt/echo — owner lint-passes hook text carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled-phone or digit-script-phone content toward approval and echoes hook, post-caption lint issues and unknown status verbatim, unbounded, and throws echoing on a throwing getter']);
    }
    const value = dry({ status: params.status, action: params.action, sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['upload reel withheld']);
    return pass(value, ['dry upload-reel plan only — no draft built, lint passed or approval granted here, approval gate untouched']);
  }, 'upload reel corrupt (throwing input) — withheld');
}

// 2. editPlan — screened title validates, canonicalises
// verbatim, binds a fingerprint and compiles.
export async function strictEditPlanPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['title', 'sceneRole', 'formatId', 'sceneCount'])
      || !textGate(params.title, 300)
      || !textGate(params.sceneRole, 40)
      || !textGate(params.formatId, 80)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1
      || (params.sceneCount as number) > 500) {
      return block(['edit plan corrupt/echo — owner validates title/role text carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone content with zero errors, quotes it verbatim in the canonical plan, binds a fingerprint and compiles steps, and throws echoing on a throwing getter']);
    }
    const value = dry({ sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['edit plan withheld']);
    return pass(value, ['dry edit-plan plan only — no plan validated, canonicalised, fingerprinted or compiled here, approval gate untouched']);
  }, 'edit plan corrupt (throwing input) — withheld');
}

// 3. runAssetReferences — screened ids trusted as
// creator-owned references.
export async function strictRunAssetReferencesPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['assetId', 'claimedId', 'origin'])
      || !textGate(params.assetId, 200)
      || !textGate(params.claimedId, 200)
      || (params.origin !== 'creator_original' && params.origin !== 'licensed_stock'
        && params.origin !== 'ai_generated_reference' && params.origin !== 'licensed_audio'
        && params.origin !== 'text_card' && params.origin !== 'proof_card')) {
      return block(['run asset references corrupt/echo — owner accepts ids carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled-phone or digit-script-phone text as direct references, creator-owned material and trusted claimed creator ids selected for the run']);
    }
    const value = dry({ origin: params.origin, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['run asset references withheld']);
    return pass(value, ['dry run-asset-references plan only — no material trusted, selected or licence cleared here, licence unknown, approval gate untouched']);
  }, 'run asset references corrupt (throwing input) — withheld');
}

// 4. goldenSet — screened basis echoed in the agreement
// report; throwing case getter echoes.
export async function strictGoldenSetPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['basis', 'caseId', 'caseCount'])
      || !textGate(params.basis, 200)
      || !textGate(params.caseId, 200)
      || !Number.isInteger(params.caseCount)
      || (params.caseCount as number) < 1
      || (params.caseCount as number) > 100) {
      return block(['golden set corrupt/echo — owner echoes basis text carrying secret-label token-label leet-cleared disregard forget override injection spelled-phone or digit-script-phone content verbatim in the agreement report and throws echoing on a throwing case getter']);
    }
    const value = dry({ caseCount: params.caseCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['golden set withheld']);
    return pass(value, ['dry golden-set plan only — no case evaluated, agreement reported or score derived here, approval gate untouched']);
  }, 'golden set corrupt (throwing input) — withheld');
}

export const BATCH111_OWNER_FIXES: string[] = [
  '1. src/lib/uploadReel: screen hook/caption/voiceover/post-caption text in evaluateUploadCopy with the proofCard hasUnsafeClaimText belt (secret/token labels incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123, guaranteeing, leet clearance such as cl34red, disregard/forget/override injection, spelled phone, digit-script phone) so such copy can never lintPassed toward decideUploadReel approval; withhold screened hook and post-caption lint issues generic in recomputeUploadReelLint check details/blocking issues and unknown status/action generic in decideUploadReel instead of echoing verbatim; bound scenes and post-caption lintIssues before scanning/echoing; snapshot input/status getter-safely, never echoing. Bare secret/token noun prose stays ordinary prose.',
  '2. src/lib/editPlan: widen editPlanTextUnsafe the owner-fold way (secret/token labels incl. squashed/leet, guaranteeing and other guarantee inflections, leet clearance such as cl34red, disregard/forget/override alongside ignore injection, spelled phone; digit-script phone already folded) so such title/scene id/role/param text is a validation error withheld generic, never quoted by canonicalEditPlan, never fingerprint-bound and never compiled; snapshot plan/scene/node input getter-safely in validateEditPlan so a throwing getter fails closed generic, never echoing.',
  '3. src/lib/runAssetReferences: screen asset ids in cleanAssetId with the same belt (secret/token label+code incl. squashed/leet, guaranteeing, cl34red, disregard/forget/override injection, spelled and digit-script phone) so such ids earn no direct-reference, creator-owned or claimed-creator trust and selectUsedMaterialsForRun never selects them; keep the existing getter-safe, bounded, duplicate-twin and ASCII phone-like refusals. Ordinary ids and bare secret/token noun ids stay usable.',
  '4. src/lib/goldenSet: widen the buildAgreementReport basis screen the same way (secret/token labels incl. squashed/leet, leet clearance such as cl34red, disregard/forget/override alongside ignore, spelled and digit-script phone; guaranteeing already refused) so such basis text is refused generic instead of echoed verbatim in the minted agreement report; snapshot result rows/cases getter-safely so a throwing case getter fails closed generic, never echoing.',
];

export type Batch111QuotaLane = 'critique' | 'generation';
export interface Batch111QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch111QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch111QuotaLane[], licenceNote: string): Batch111QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH111_HUNT_QUALITY_SPECS: Batch111QualitySpec[] = [
  spec('fishing-cat-paw-dip-reveal', 'hook/creator material',
    ['critique'], 'creator-owned fishing cat footage; any stock licence verbatim, never cleared'),
  spec('marbled-cat-tail-curl-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned marbled cat footage; any stock licence verbatim, never cleared'),
  spec('flat-headed-cat-stream-step-reveal', 'hook/saveability',
    ['critique'], 'creator-owned flat-headed cat footage; any stock licence verbatim, never cleared'),
  spec('andean-cat-rock-perch-reveal', 'originality/retention',
    ['critique'], 'creator-owned Andean cat footage; any stock licence verbatim, never cleared'),
];
