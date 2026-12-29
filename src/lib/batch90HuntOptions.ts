// Batch 90 hunt (part 3) — fresh modules not hunted in recent
// batches (checked IMPLEMENTATION_RAPID_LIST hunt sections +
// batch76-89 hunt files: src/lib/approvalIntegrity,
// src/lib/assetVerification, src/lib/stockLicenceRecord and
// src/lib/uploadChecksum appear in none of them; the parallel
// failureFloor/apiClient/rapidListFormat/nightSampler owner
// fixes are untouched here; residual defects after their old
// batch39-65 hardening). Probes in-memory only, fake
// numbers/phones; no network/provider/real store/ledger/media,
// no binary exec by the guard. Guards only: owners NOT edited;
// BATCH90_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch90Hunt.test.ts):
// approvalIntegrity verifyApprovalBindingV2 trusts a caller-
// supplied legacyFingerprint when legacyContent is absent: a
// forged legacy fingerprint equal to the stored value re-binds
// arbitrary safe v2 content (bound_match_legacy_rebind) with
// no legacy content ever recomputed; caller safety-audit paths
// and auditFingerprintSafety paths echo guarantee/phone object
// keys verbatim, strictStableStringify throws echoing the key,
// and 20k-deep content RangeErrors the strict form; reel
// fingerprint ignores scene voiceLineStartSec/EndSec and
// voiceStale swaps, upload fingerprint ignores postCaption
// style swaps; agencyClipResetAfterEdit resurrects a garbage
// 'REJECTED' status to pending and throws on null, and
// findAgencyClipForUploadReel returns the first of duplicate
// uploadReelIds even when it is the rejected clip.
// assetVerification sceneVisualRecordProblems never checks
// verifiedAt (year 2999 passes), checkedAt freshness (1970
// passes), byte plausibility (999999999999999 passes), URL
// scheme (javascript: sourceUrl and an https ?key= pageUrl
// pass), a phone-shaped cachePath, or a Myanmar-digit phone
// author (digit-fold bases miss Myanmar) — summarize reads
// allOk:true; a double-percent-encoded traversal cachePath
// passes; buildSceneVisualRecord spreads raw extra fields
// (guarantee/phone) and the javascript: sourceUrl verbatim
// into the persisted record; formatVerificationLine echoes
// the phone-shaped path.
// stockLicenceRecord audit never binds a pick to the scene's
// asset: a CC0 pick for asset-OTHER audits a scene bound to
// asset-real at unknownShare 0; leet 'guar4nteed' plus hyphen
// 'all-rights-cleared' licence prose is copied verbatim with
// licenceUnknown:false and audits unknownShare 0; creator
// credit keeps clearance prose + a Bengali-digit phone,
// sourcePageUrl keeps ?key= secret + phone query, a >500-char
// URL is silently truncated to a different URL, and a
// guarantee + spelled-phone provenance note survives sanitize.
// uploadChecksum checksumManifestWarnings reads [] for an
// all-null digest manifest and for whole==the only present
// chunk digest in a 3-chunk file; chunksNeedingResend reads
// [] (nothing missing) when wholeFileSha256 is garbage and
// throws echoing a getter error; emptyChecksumManifest
// silently nulls a malformed whole-file digest (caller reads
// a bound manifest); isValidSha256Hex accepts whitespace-
// padded uppercase digests; sha256Hex reinterprets any
// ArrayBuffer view's bytes while verifyChecksum rejects the
// same DataView as malformed_data.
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
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
export function sensitiveHit90(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit90(v)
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
    || sensitiveHit90(v) || GUARANTEE.test(v) || CLEARANCE.test(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password
      && ![...u.searchParams.keys()].some((k) =>
        /^(key|api[_-]?key|token|secret|sig|signature|auth|phone)$/i.test(k));
  } catch { return false; }
};

// 1. approvalIntegrity — caller legacy fingerprint re-binds
// arbitrary content; key echo; unbound timing/style swaps.
export async function strictApprovalBindingPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['storedKind', 'legacyContentRecomputed',
        'sceneCount', 'voiceTimingBound', 'captionStyleBound',
        'contentDepth', 'contentBytes', 'disclosure'])
      || !['v2', 'legacy', 'unbound'].includes(params.storedKind as string)
      || (params.storedKind === 'legacy'
        && params.legacyContentRecomputed !== true)
      || !intIn(params.sceneCount, 1, 24)
      || params.voiceTimingBound !== true
      || params.captionStyleBound !== true
      || !intIn(params.contentDepth, 1, 32)
      || !intIn(params.contentBytes, 1, 200_000)
      || !textGate(params.disclosure, 1000)) {
      return block(['approval binding corrupt/forged/echo/unbounded — owner re-binds arbitrary content on a caller-supplied legacy fingerprint with no legacy content recomputed, echoes guarantee/phone keys in audit paths and strict-form throws, RangeErrors on 20k-deep content, and its reel/upload fingerprints ignore voice-timing, voiceStale and caption-style swaps']);
    }
    const value = dry({
      storedKind: params.storedKind, sceneCount: params.sceneCount,
      licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['approval binding withheld']);
    return pass(value, ['dry approval-binding plan only — no approval recorded or changed, human approval gate untouched']);
  }, 'approval binding corrupt (throwing input) — withheld');
}

// 2. assetVerification — 2999/1970/javascript:/phone-path
// record reads allOk; build spreads extras verbatim.
export async function strictAssetVerificationPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['sceneIndex', 'mediaType', 'assetId',
        'cachePath', 'sha256', 'bytes', 'sourceUrl', 'pageUrl',
        'licence', 'author', 'checkedAtMs', 'verifiedAtMs',
        'decodeChecked'])
      || !intIn(params.sceneIndex, 0, 100)
      || !['video', 'image'].includes(params.mediaType as string)
      || typeof params.assetId !== 'string' || !SLUG.test(params.assetId)
      || typeof params.cachePath !== 'string'
      || !/^data\/[A-Za-z0-9._/-]+$/.test(params.cachePath)
      || params.cachePath.includes('..') || params.cachePath.includes('%')
      || sensitiveHit90(params.cachePath) || GUARANTEE.test(params.cachePath)
      || typeof params.sha256 !== 'string'
      || !/^[0-9a-f]{64}$/.test(params.sha256)
      || !intIn(params.bytes, 1, 500 * 1024 * 1024)
      || (params.sourceUrl !== '' && !httpsClean(params.sourceUrl))
      || (params.pageUrl !== '' && !httpsClean(params.pageUrl))
      || !textGate(params.licence, 200)
      || !(params.author === '' || textGate(params.author, 200))
      || !clockOk(params.checkedAtMs)
      || !clockOk(params.verifiedAtMs)
      || Math.abs((params.verifiedAtMs as number)
        - (params.checkedAtMs as number)) > 5 * 60_000
      || Date.now() - (params.checkedAtMs as number) > 30 * 86_400_000
      || params.decodeChecked !== true) {
      return block(['asset verification corrupt/clock/echo — owner reads allOk over a verifiedAt in 2999, a 1970 checkedAt, 999999999999999 bytes, a javascript: sourceUrl, an https key-query pageUrl, a phone-shaped cachePath and a Myanmar-digit phone author, passes double-encoded traversal, and build spreads guarantee/phone extras verbatim']);
    }
    const value = dry({
      sceneIndex: params.sceneIndex, mediaType: params.mediaType,
      bytes: params.bytes, licence: params.licence,
    });
    if (!outGate(value, 10_000)) return block(['asset verification withheld']);
    return pass(value, ['dry asset-verification plan only — no file read or decoded, licence verbatim, never cleared, approval gate untouched']);
  }, 'asset verification corrupt (throwing input) — withheld');
}

// 3. stockLicenceRecord — pick not bound to scene asset;
// leet/hyphen clearance licence audits clean.
export async function strictStockLicencePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['sceneNumber', 'sceneAssetId', 'pickAssetId',
        'licence', 'licenceUnknown', 'commercialAllowed',
        'creatorCredit', 'sourcePageUrl', 'neededScenes', 'pickCount'])
      || !intIn(params.sceneNumber, 1, 100)
      || typeof params.sceneAssetId !== 'string'
      || !SLUG.test(params.sceneAssetId)
      || params.pickAssetId !== params.sceneAssetId
      || !textGate(params.licence, 200)
      || typeof params.licenceUnknown !== 'boolean'
      || typeof params.commercialAllowed !== 'boolean'
      || (params.licenceUnknown && params.commercialAllowed)
      || !(params.creatorCredit === null
        || textGate(params.creatorCredit, 200))
      || !(params.sourcePageUrl === null
        || httpsClean(params.sourcePageUrl))
      || !intIn(params.neededScenes, 1, 100)
      || !intIn(params.pickCount, 0, 100)) {
      return block(['stock licence corrupt/mismatched/echo — owner audits a CC0 pick for a different asset at unknownShare 0, copies leet-guarantee hyphen-clearance licence prose verbatim as licenceUnknown false, keeps clearance/Bengali-phone credit and key-query phone URLs, silently truncates long URLs, and keeps guarantee spelled-phone provenance notes']);
    }
    const value = dry({
      sceneNumber: params.sceneNumber, licence: params.licence,
      licenceUnknown: params.licenceUnknown,
    });
    if (!outGate(value, 10_000)) return block(['stock licence withheld']);
    return pass(value, ['dry stock-licence plan only — licence verbatim, never cleared, approval gate untouched']);
  }, 'stock licence corrupt (throwing input) — withheld');
}

// 4. uploadChecksum — empty warnings, garbage whole digest
// reads nothing-missing, malformed whole silently nulled.
export async function strictUploadChecksumPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['sizeBytes', 'chunkSize', 'totalChunks',
        'chunkDigestCount', 'missingDigestCount',
        'duplicateDigestCount', 'wholeFileSha256', 'claimComplete'])
      || !intIn(params.sizeBytes, 1, 3 * 1024 * 1024 * 1024)
      || !intIn(params.chunkSize, 1, 64 * 1024 * 1024)
      || !intIn(params.totalChunks, 1, 1_000_000)
      || params.totalChunks
        !== Math.ceil((params.sizeBytes as number)
          / (params.chunkSize as number))
      || params.chunkDigestCount !== params.totalChunks
      || !intIn(params.missingDigestCount, 0, 1_000_000)
      || !intIn(params.duplicateDigestCount, 0, 1_000_000)
      || typeof params.wholeFileSha256 !== 'string'
      || !/^[0-9a-f]{64}$/.test(params.wholeFileSha256)
      || typeof params.claimComplete !== 'boolean'
      || (params.claimComplete
        && (params.missingDigestCount !== 0
          || params.duplicateDigestCount !== 0))) {
      return block(['upload checksum corrupt/unbound/echo — owner warnings read empty over all-null digests and whole-equals-only-chunk, resend reads nothing-missing over a garbage whole-file digest and throws echoing getter errors, a malformed whole digest is silently nulled at manifest build, and whitespace-padded uppercase digests validate']);
    }
    const value = dry({
      totalChunks: params.totalChunks, claimComplete: params.claimComplete,
      licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['upload checksum withheld']);
    return pass(value, ['dry upload-checksum plan only — no bytes hashed or uploaded, approval gate untouched']);
  }, 'upload checksum corrupt (throwing input) — withheld');
}

export const BATCH90_OWNER_FIXES: string[] = [
  '1. src/lib/approvalIntegrity: require legacyContent and recompute the legacy fingerprint in verifyApprovalBindingV2, ignoring any caller legacyFingerprint exactly as caller v2 fingerprints are ignored (today a forged legacy fingerprint equal to the stored value re-binds arbitrary safe content with no legacy content ever checked); bind scene voiceLineStartSec/voiceLineEndSec/voiceStale and upload postCaption style/id into the v2 content (swaps keep the approved fingerprint today); bound content depth/size and redact object keys in audit paths and strict-form errors instead of echoing guarantee/phone keys and RangeErroring at 20k depth; exact-status-check agencyClipResetAfterEdit (a garbage REJECTED status resurrects to pending today, null throws) and make duplicate uploadReelId clips ambiguous in findAgencyClipForUploadReel instead of first-wins.',
  '2. src/lib/assetVerification: check verifiedAt (present, sane clock, agrees with checkedAt), checkedAt freshness, byte plausibility and sha256 presence in sceneVisualRecordProblems (2999 verifiedAt, 1970 checkedAt and 999999999999999 bytes read allOk today); scheme-allowlist sourceUrl/pageUrl to clean https with no secret query (javascript: and ?key= pass today); screen cachePath for phone/guarantee and repeated percent-decoding (phone path echoes in the line and double-encoded traversal passes today); widen digit folding beyond the current bases (a Myanmar-digit phone author passes today); rebuild buildSceneVisualRecord field-by-field instead of spreading raw extras verbatim.',
  '3. src/lib/stockLicenceRecord: bind audit/sanitize picks to the scene assetId (and rung/source) so a CC0 pick for a different asset cannot audit unknownShare 0; widen licence-label screening to leet guarantee and hyphenated clearance with folded/spelled digits (guar4nteed all-rights-cleared copies verbatim, licenceUnknown false, audits clean today); screen creatorCredit/source for clearance/guarantee/folded phones and sourcePageUrl for secret/phone query (kept verbatim today); reject overlong URLs instead of silently truncating to a different URL; screen guarantee/spelled phones in provenance notes.',
  '4. src/lib/uploadChecksum: make checksumManifestWarnings flag missing/malformed digests and whole-equals-any-chunk in a multi-chunk manifest (all-null and whole-equals-only-present-chunk read [] today); make chunksNeedingResend validate wholeFileSha256 and fail closed on getters instead of reading [] over garbage and throwing echo; surface a malformed whole-file digest in emptyChecksumManifest instead of silently nulling it; reject whitespace-padded/uppercase digests at the strict boundary or normalise explicitly everywhere; align sha256Hex/verifyChecksum view handling (any view reinterprets in one, DataView is malformed in the other today).',
];

export type Batch90QuotaLane = 'critique' | 'generation';
export interface Batch90QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch90QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch90QuotaLane[], licenceNote: string): Batch90QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH90_HUNT_QUALITY_SPECS: Batch90QualitySpec[] = [
  spec('tarsier-eye-shine-reveal', 'hook/creator material',
    ['critique'], 'creator-owned tarsier footage; any stock licence verbatim, never cleared'),
  spec('ocelot-spot-pattern-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned ocelot footage; any stock licence verbatim, never cleared'),
  spec('kinkajou-tail-curl-reveal', 'hook/saveability',
    ['critique'], 'creator-owned kinkajou footage; any stock licence verbatim, never cleared'),
  spec('serval-ear-swivel-reveal', 'originality/retention',
    ['critique'], 'creator-owned serval footage; any stock licence verbatim, never cleared'),
];
