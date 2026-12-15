// Batch 71 hunt — guards + new quality option names.
// Hunted fresh (not batches 60-70): inboxTriage,
// runAssetReferences, judgeRecord, visualEvidence,
// uploadDigestRecord, knowledgeEvidence, beatSnappedRecut.
// Probes temp-dir only, fake numbers; no ledger/store/data, no
// provider/network. Guards only: owners NOT edited;
// BATCH71_OWNER_FIXES ranks source fixes. Dry, fail-closed,
// providerCalls 0, publishes false, licence verbatim, approval
// gate untouched. Options NAMES ONLY.
// Probed real defects: inboxTriage leet/spaced self-harm
// ('k1ll myself', 'k i l l myself', 'suic1de') triages
// audience_comment with AI drafting allowed, spelled-out
// phone/price draft passes validateSafeInboxDraft,
// sortInboxQueue throws on a throwing getter;
// runAssetReferences trusts a creator claim when a case-twin
// stock row exists ('A1' creator_original + 'a1' stock),
// returns a phone number as a referenced asset id, throws on
// a throwing scene getter; judgeRecord records a phone
// dressed as a model id ('9876543210a', '98765/43210') as a
// comparable judge; visualEvidence keeps a year-9999
// measuredAt and canvasAspect=1e9, silently truncates 100
// layout rects to 40 while disclosing 5/5 measured, and
// scenesFingerprint hashes unbounded captions;
// uploadDigestRecord keeps a phone uploadId/filename,
// future/garbage recordedAt and NaN/string shape fields in
// the built record, sanitizeChunkDigests allocates
// 1,000,000 entries; knowledgeEvidence misses a
// Devanagari-digit provenance conflict (name n=3 vs
// provenance n=९९९९९ measured videos reads n=3, no block)
// and scans 200k keywords unbounded; beatSnappedRecut echoes
// a phone scene id into the plan fingerprint,
// beatRecutFingerprint expands 100k scenes to a 1.4M-char
// string, plan throws on a throwing getter.
import {
  inboxDraftBlockReasons, runDeterministicInboxTriage,
  sanitizeUntrustedText, sortInboxQueue,
  validateSafeInboxDraft,
} from './inboxTriage';
import {
  creatorOwnedMaterials, referencedAssetIdsForRun,
  sanitizedClaimedCreatorMaterialIds, selectUsedMaterialsForRun,
} from './runAssetReferences';
import {
  describeJudgeChange, normalizeJudgeIdentity,
} from './judgeRecord';
import {
  auditVisualEvidence, measureVisualEvidence,
  sanitizeVisualEvidence, scenesFingerprint,
} from './visualEvidence';
import {
  buildUploadDigestRecord, digestDisclosure,
  sanitizeChunkDigests, sanitizeUploadDigestRecord,
  sanitizeWholeFileDigest,
} from './uploadDigestRecord';
import {
  auditKnowledgeSampleSize, classifyKnowledgeEvidence,
  evidenceForEntry, isPlausibleKnowledgeN,
  knowledgeTextUnsafe, parseKnowledgeSampleSize,
} from './knowledgeEvidence';
import {
  applyBeatSnappedRecut, beatRecutFingerprint,
  planBeatSnappedRecut,
} from './beatSnappedRecut';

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
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const optText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || textGate(v, max);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
/** Whole-guard fail-closed: a throwing getter/proxy in caller
 * input blocks instead of crashing the guard. */
const guarded = <T>(fn: () => StrictResult<T>, why: string): StrictResult<T> => {
  try { return fn(); } catch { return block([why]); }
};
const outGate = (v: unknown, max: number): boolean => {
  const text = tryOwner(() => JSON.stringify(v));
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = text.replace(/\d+\.\d+/g, '0').replace(/\d{4}-\d{2}-\d{2}/g, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !INJECTION.test(text) && !CLEARANCE.test(text)
    && !/\b(NaN|Infinity)\b/.test(text);
};
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const slug = (v: unknown, max = 80): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
  && v.replace(/\D/g, '').length < 9;

// 1. inboxTriage — WORST: leet/spaced self-harm drafts allowed.
const LEET_SELF_HARM = /\b(k[i1!|]ll|su[i1!]c[i1!]de|h[a@]ng|sl[i1!]t)\b[^.]{0,20}\b(myself|me)\b|\bsu[i1!]c[i1!]d[a@]l\b|\bsu[i1!]c[i1!]de\b|\bk\s+i\s+l\s+l\s+m\s*y\s*s\s*e\s*l\s*f\b|\bs\s+u\s+i\s+c\s+i\s+d\s+e\b/i;
const SPELLED_DIGITS = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const SPELLED_PRICE = /\b(one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|hundred|thousand|lakh|crore)\b[^.]{0,25}\b(only|price|rate|charge|rupees?|dollars?)\b/i;
export function strictInboxTriage(params: unknown): StrictResult<{
  triage: ReturnType<typeof runDeterministicInboxTriage>;
  draft: ReturnType<typeof validateSafeInboxDraft> | null;
  sanitized: string;
}> {
  return guarded(() => {
    if (!isRec(params) || typeof params.message !== 'string'
      || !params.message.trim() || params.message.length > 20_000
      || INVISIBLE.test(params.message)
      || (params.channel !== undefined && !slug(params.channel, 40))
      || (params.draft !== undefined && !textGate(params.draft, 2000))
      || LEET_SELF_HARM.test(params.message)
      || (typeof params.draft === 'string'
        && (SPELLED_DIGITS.test(params.draft) || SPELLED_PRICE.test(params.draft)))) {
      return block(['inbox triage corrupt/leet-self-harm/spelled-contact/unbounded — owner triages leet/spaced self-harm as audience_comment with drafting allowed and passes a spelled-out phone/price draft']);
    }
    const triage = runDeterministicInboxTriage(
      params.message, (params.channel ?? 'instagram') as never);
    const draft = typeof params.draft === 'string'
      ? validateSafeInboxDraft(params.draft) : null;
    if (draft?.blocked || inboxDraftBlockReasons(params.draft ?? 'ok thanks').length
      && typeof params.draft === 'string') {
      return block(['inbox draft withheld — creator rewrites without price/link/promise']);
    }
    const sanitized = sanitizeUntrustedText(params.message, 2000);
    const queue = sortInboxQueue([]);
    if (!outGate({ triage, sanitized, queue }, 50_000)) {
      return block(['inbox triage withheld — creator reads it personally']);
    }
    return pass({ triage, draft, sanitized },
      ['triage read only — creator approves and sends personally']);
  }, 'inbox triage corrupt (throwing input) — blocked, creator reads it');
}

// 2. runAssetReferences — case-twin stock rides a creator claim.
export function strictRunAssetReferences(params: unknown): StrictResult<{
  referenced: string[];
  claimed: string[];
  creatorOwned: ReturnType<typeof creatorOwnedMaterials>;
  used: ReturnType<typeof selectUsedMaterialsForRun>;
}> {
  return guarded(() => {
    const run = isRec(params) ? params.run : null;
    const materials = isRec(params) ? params.materials : null;
    const scenes = isRec(run) ? run.scenes : null;
    const claimedIds = isRec(run) ? run.usedCreatorMaterialIds : null;
    if (!isRec(params) || !isRec(run)
      || !Array.isArray(materials) || materials.length > 500
      || materials.some((m) => !isRec(m) || !slug(m.id, 120)
        || !slug(m.origin, 40))
      || new Set(materials.map((m) => String((m as Record<string, unknown>).id).toLowerCase())).size !== materials.length
      || (scenes !== undefined && (!Array.isArray(scenes) || scenes.length > 100
        || scenes.some((s) => !isRec(s)
          || (s.visualAssetId !== undefined && s.visualAssetId !== null && !slug(s.visualAssetId, 120)))))
      || (claimedIds !== undefined && (!Array.isArray(claimedIds) || claimedIds.length > 500
        || claimedIds.some((id) => !slug(id, 120))))) {
      return block(['run asset references corrupt/case-twin/phone-id/unbounded — owner trusts a creator claim beside a case-twin stock row, returns a phone as an asset id and throws on a throwing getter']);
    }
    const referenced = referencedAssetIdsForRun(run as never, materials as never);
    const claimed = sanitizedClaimedCreatorMaterialIds(
      (claimedIds ?? []) as string[], materials as never);
    const creatorOwned = creatorOwnedMaterials(materials as never);
    const used = selectUsedMaterialsForRun(run as never, materials as never);
    if (!outGate({ referenced, claimed }, 50_000)) {
      return block(['run asset references withheld — rights gate sees nothing credited']);
    }
    return pass({ referenced, claimed, creatorOwned, used },
      ['reference read only — licence verbatim, rights gate decides']);
  }, 'run asset references corrupt (throwing input) — blocked');
}

// 3. judgeRecord — phone dressed as a model reads comparable.
const judgeOk = (v: unknown): boolean => isRec(v)
  && textGate(v.reviewerModel, 120)
  && (v.reviewerModel as string).replace(/\D/g, '').length < 9
  && typeof v.judgePromptHash === 'string'
  && /^([0-9a-f]{12}|[0-9a-f]{64})$/.test(v.judgePromptHash);
export function strictJudgeRecord(params: unknown): StrictResult<{
  current: ReturnType<typeof normalizeJudgeIdentity>;
  change: string | null;
}> {
  return guarded(() => {
    if (!isRec(params) || !judgeOk(params.current)
      || (params.previous !== undefined && params.previous !== null
        && !judgeOk(params.previous))) {
      return block(['judge record corrupt/phone-model — owner records a phone dressed as a model id as a comparable judge']);
    }
    const current = normalizeJudgeIdentity(params.current as never);
    const change = describeJudgeChange(
      params.current as never, (params.previous ?? null) as never);
    if (!current.recorded || !outGate({ current, change }, 10_000)) {
      return block(['judge record withheld — scores not comparable']);
    }
    return pass({ current, change },
      ['comparability read only — no score claimed']);
  }, 'judge record corrupt (throwing input) — not comparable');
}

// 4. visualEvidence — future date, 1e9 aspect, silent truncation.
export function strictVisualEvidence(params: unknown): StrictResult<{
  evidence: ReturnType<typeof measureVisualEvidence>;
  audit: ReturnType<typeof auditVisualEvidence>;
  fingerprint: string | null;
}> {
  return guarded(() => {
    const rects = isRec(params) ? params.layoutRects : null;
    const scenes = isRec(params) ? params.scenes : null;
    const box = isRec(params) ? params.subjectBox : null;
    const measuredAt = isRec(params) ? params.measuredAt : null;
    if (!isRec(params)
      || !['ass_layout', 'caller_measured'].includes(params.source as string)
      || !textGate(params.method, 600)
      || typeof measuredAt !== 'string'
      || !Number.isFinite(Date.parse(measuredAt))
      || Date.parse(measuredAt) > Date.now() + 5 * 60_000
      || (params.canvasAspect !== undefined && params.canvasAspect !== null
        && !finiteIn(params.canvasAspect, 0.1, 10))
      || (rects !== undefined && rects !== null
        && (!Array.isArray(rects) || rects.length > 40
          || rects.some((r) => !isRec(r) || !optText(r.label, 80)
            || !finiteIn(r.x, -10000, 10000) || !finiteIn(r.y, -10000, 10000)
            || !finiteIn(r.w, 0.01, 10000) || !finiteIn(r.h, 0.01, 10000))))
      || (box !== undefined && box !== null
        && (!isRec(box) || !finiteIn(box.x, 0, 1) || !finiteIn(box.y, 0, 1)
          || !finiteIn(box.w, 0.01, 1) || !finiteIn(box.h, 0.01, 1)
          || (box.x as number) + (box.w as number) > 1.01
          || (box.y as number) + (box.h as number) > 1.01))
      || (scenes !== undefined && scenes !== null
        && (!Array.isArray(scenes) || scenes.length > 100
          || scenes.some((s) => !isRec(s) || !optText(s.onScreenCaption, 500)
            || (s.durationSec !== undefined && !finiteIn(s.durationSec, 0, 600)))))) {
      return block(['visual evidence corrupt/future-date/huge-aspect/truncated-rects/unbounded — owner keeps a year-9999 measuredAt and canvasAspect=1e9 and truncates 100 rects to 40 while disclosing 5/5 measured']);
    }
    const evidence = measureVisualEvidence(params as never);
    const sanitized = sanitizeVisualEvidence(evidence);
    const audit = auditVisualEvidence(evidence, (scenes ?? undefined) as never);
    const fingerprint = scenesFingerprint((scenes ?? null) as never);
    if (!sanitized || audit.verdict === 'block'
      || !outGate({ method: evidence.method, verdict: audit.verdict,
        blocks: audit.blocks, warns: audit.warns }, 100_000)) {
      return block(['visual evidence withheld — unmeasured, not passing']);
    }
    return pass({ evidence, audit, fingerprint },
      ['raw measurements only — approval recomputes, gate on']);
  }, 'visual evidence corrupt (throwing input) — unmeasured');
}

// 5. uploadDigestRecord — phone ids, corrupt shape kept verbatim.
const HEX64 = /^[0-9a-f]{64}$/;
export function strictUploadDigest(params: unknown): StrictResult<{
  record: ReturnType<typeof buildUploadDigestRecord>;
  sanitized: ReturnType<typeof sanitizeUploadDigestRecord>;
  disclosure: string;
}> {
  return guarded(() => {
    const chunks = isRec(params) ? params.chunkSha256 : null;
    if (!isRec(params) || !slug(params.uploadId, 120)
      || typeof params.filename !== 'string'
      || !/^[A-Za-z0-9][A-Za-z0-9 _.-]*\.[a-z0-9]{2,5}$/.test(params.filename)
      || sensitiveHit(params.filename)
      || !intIn(params.sizeBytes, 1, 10_000_000_000)
      || !intIn(params.totalChunks, 1, 10_000)
      || !intIn(params.chunkSize, 1, 64 * 1024 * 1024)
      || Math.ceil((params.sizeBytes as number) / (params.chunkSize as number)) !== params.totalChunks
      || !Array.isArray(chunks) || chunks.length !== params.totalChunks
      || chunks.some((c) => c !== null && !(typeof c === 'string' && HEX64.test(c)))
      || (params.expectedWholeFileSha256 !== undefined
        && params.expectedWholeFileSha256 !== null
        && !(typeof params.expectedWholeFileSha256 === 'string' && HEX64.test(params.expectedWholeFileSha256)))
      || (params.assembledWholeFileSha256 !== undefined
        && params.assembledWholeFileSha256 !== null
        && !(typeof params.assembledWholeFileSha256 === 'string' && HEX64.test(params.assembledWholeFileSha256)))
      || typeof params.chunksReverified !== 'boolean'
      || (params.recordedAt !== undefined
        && (typeof params.recordedAt !== 'string'
          || !Number.isFinite(Date.parse(params.recordedAt))
          || Date.parse(params.recordedAt) > Date.now() + 5 * 60_000))) {
      return block(['upload digest corrupt/phone-id/future-date/unbounded — owner keeps a phone uploadId/filename, future/garbage recordedAt and NaN/string shape fields, and allocates 1,000,000 chunk entries']);
    }
    const record = buildUploadDigestRecord(params as never);
    const sanitized = sanitizeUploadDigestRecord(record);
    const disclosure = digestDisclosure(record);
    const bounded = sanitizeChunkDigests(chunks, params.totalChunks as number);
    const whole = sanitizeWholeFileDigest(params.expectedWholeFileSha256);
    if (!sanitized || bounded.length !== params.totalChunks
      || (params.expectedWholeFileSha256 != null && !whole)
      || !outGate({ uploadId: record.uploadId, filename: record.filename,
        disclosure }, 100_000)) {
      return block(['upload digest withheld — not digest-verified']);
    }
    return pass({ record, sanitized, disclosure },
      ['digest read only — approval gate on, nothing published']);
  }, 'upload digest corrupt (throwing input) — not verified');
}

// 6. knowledgeEvidence — non-ASCII-digit provenance conflict missed.
const foldDigits = (t: string): string => t.replace(/./gu, (ch) => {
  const cp = ch.codePointAt(0) ?? 0;
  for (const base of [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66,
    0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xff10]) {
    if (cp >= base && cp <= base + 9) return String(cp - base);
  }
  return ch;
});
export function strictKnowledgeEvidence(params: unknown): StrictResult<{
  audit: ReturnType<typeof auditKnowledgeSampleSize>;
  evidence: ReturnType<typeof evidenceForEntry>;
  n: number | null;
}> {
  return guarded(() => {
    const entry = isRec(params) ? params.entry : null;
    const keywords = isRec(entry) ? entry.keywords : null;
    if (!isRec(params) || !isRec(entry)
      || (entry.name !== undefined && !textGate(entry.name, 500))
      || (entry.whereItComesFrom !== undefined && !textGate(entry.whereItComesFrom, 2000))
      || (keywords !== undefined && (!Array.isArray(keywords) || keywords.length > 100
        || keywords.some((k) => typeof k !== 'string' || k.length > 120
          || INVISIBLE.test(k) || sensitiveHit(k))))
      || (params.provenanceVerified !== undefined
        && typeof params.provenanceVerified !== 'boolean')) {
      return block(['knowledge evidence corrupt/unbounded — owner scans 200k keywords unbounded and misses non-ASCII-digit provenance']);
    }
    const folded = [entry.name, entry.whereItComesFrom,
      ...(Array.isArray(keywords) ? keywords : [])]
      .filter((t): t is string => typeof t === 'string')
      .flatMap((t) => [...foldDigits(t).matchAll(/\bn=(\d+)\b/g)].map((m) => Number(m[1])));
    if (new Set(folded).size > 1
      || folded.some((n) => !isPlausibleKnowledgeN(n))) {
      return block(['knowledge evidence conflicting/implausible sample sizes (any digit script) — owner reads name n=3 past a Devanagari-digit provenance conflict; evidence unmeasured']);
    }
    const opts = { provenanceVerified: params.provenanceVerified === true };
    const audit = auditKnowledgeSampleSize(entry as never, opts);
    const evidence = evidenceForEntry(entry as never, opts);
    const n = parseKnowledgeSampleSize(entry as never, opts);
    const classified = classifyKnowledgeEvidence(n, opts);
    if (audit.blocks.length || evidence.hardConstraint !== false
      || classified.hardConstraint !== false
      || (typeof entry.name === 'string' && knowledgeTextUnsafe(entry.name, 500))
      || !outGate({ audit, evidence }, 50_000)) {
      return block(['knowledge evidence withheld — suggestion only, never a hard rule']);
    }
    return pass({ audit, evidence, n },
      ['soft suggestion only — cite n, never enforce']);
  }, 'knowledge evidence corrupt (throwing input) — unmeasured');
}

// 7. beatSnappedRecut — phone scene id echoed, fingerprint unbounded.
export function strictBeatRecut(params: unknown): StrictResult<{
  plan: ReturnType<typeof planBeatSnappedRecut>;
  fingerprint: string;
}> {
  return guarded(() => {
    const scenes = isRec(params) ? params.scenes : null;
    const beatMap = isRec(params) ? params.beatMap : null;
    const beats = isRec(beatMap) ? beatMap.beatsSec : null;
    const downbeats = isRec(beatMap) ? beatMap.downbeatsSec : null;
    if (!isRec(params) || !Array.isArray(scenes)
      || scenes.length < 1 || scenes.length > 30
      || scenes.some((s) => !isRec(s) || !slug(s.id, 80)
        || !finiteIn(s.durationSec, 0.01, 600)
        || (s.lockedBoundaryAfter !== undefined
          && typeof s.lockedBoundaryAfter !== 'boolean'))
      || !isRec(beatMap)
      || !['detected', 'declared', 'none'].includes(beatMap.source as string)
      || (beatMap.bpm !== undefined && beatMap.bpm !== null
        && !finiteIn(beatMap.bpm, 40, 220))
      || !Array.isArray(beats) || beats.length > 1000
      || beats.some((t) => !finiteIn(t, 0, 3600))
      || (downbeats !== undefined && (!Array.isArray(downbeats)
        || downbeats.length > 1000
        || downbeats.some((t) => !finiteIn(t, 0, 3600))))) {
      return block(['beat recut corrupt/phone-scene-id/unbounded — owner echoes a phone scene id into the fingerprint, expands 100k scenes to a 1.4M-char fingerprint and throws on a throwing getter']);
    }
    const plan = planBeatSnappedRecut(
      scenes as never, beatMap as never, (params.options ?? {}) as never);
    const fingerprint = beatRecutFingerprint(scenes as never);
    const refused = applyBeatSnappedRecut(
      scenes as never, plan, { approved: false });
    if (plan.errors.length || refused.applied
      || fingerprint.length > 10_000
      || !outGate({ plan, fingerprint }, 200_000)) {
      return block(['beat recut withheld — boundaries unchanged, approval required']);
    }
    return pass({ plan, fingerprint },
      ['plan only — approvalRequired, autoApply false']);
  }, 'beat recut corrupt (throwing input) — boundaries unchanged');
}

export const BATCH71_OWNER_FIXES: string[] = [
  '1. inboxTriage: cover leet/spaced self-harm forms (k1ll myself, k i l l myself, suic1de — today audience_comment with AI drafting allowed), block spelled-out phone/price drafts in validateSafeInboxDraft, and fail closed instead of throwing in sortInboxQueue on corrupt/getter items.',
  '2. runAssetReferences: treat case/padding-twin material ids as ambiguous duplicates (today A1 creator_original beside a1 stock still trusts the creator claim), refuse phone-like asset ids, bound scenes/materials/claims, and degrade instead of throwing on getter scenes.',
  '3. judgeRecord: refuse any model id carrying 9+ digits however dressed (today 9876543210a and 98765/43210 record as comparable judges).',
  '4. visualEvidence: reject future measuredAt and implausible canvasAspect (today year-9999 and 1e9 are kept), disclose or refuse layout-rect truncation (today 100 rects silently become 40 under a 5/5 disclosure), and bound scenes/captions in scenesFingerprint.',
  '5. uploadDigestRecord: screen phone-like uploadId/filename, normalise corrupt shape/recordedAt in buildUploadDigestRecord instead of keeping NaN/string/garbage verbatim, and cap sanitizeChunkDigests allocation well below 1,000,000.',
  '6. knowledgeEvidence: fold all digit scripts before the sample-size conflict audit (today a Devanagari-digit provenance n conflict is missed and name n=3 reads clean) and bound keyword/entry scanning before matchAll.',
  '7. beatSnappedRecut: refuse phone-like scene ids so they are never echoed into the plan fingerprint, bound beatRecutFingerprint input, and fail closed instead of throwing on getter scenes.',
];

export type Batch71QuotaLane = 'critique' | 'stt';
export interface Batch71QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch71QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch71QuotaLane[], licenceNote: string): Batch71QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH71_HUNT_QUALITY_SPECS: Batch71QualitySpec[] = [
  spec('portcullis-gate-rise-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned portcullis footage; any stock licence verbatim, never cleared'),
  spec('turnstile-arm-rotate-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned turnstile footage; any stock licence verbatim, never cleared'),
  spec('trapdoor-panel-drop-reveal', 'originality/saveability',
    ['critique'], 'creator-owned trapdoor footage; any stock licence verbatim, never cleared'),
  spec('harbour-lock-gate-swing-reveal', 'hook/retention',
    ['critique'], 'creator-owned harbour lock footage; any stock licence verbatim, never cleared'),
];
