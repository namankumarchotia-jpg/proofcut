// Batch 50 part B — problem hunt guards + new quality option names.
// Hunted fresh (not in batches 40-49 hunt sections, not owners 1-7
// being fixed this batch): licenceRules, approvalIntegrity,
// inboxTriage, trendCatalogue, stockLicenceRecord, contentSniff,
// voiceDelivery. Probes temp-dir only, fake numbers; no
// ledger/store/data touched, no provider calls. Guards only:
// owners NOT edited here; BATCH50_OWNER_FIXES ranks source fixes.
// Dry, fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options are NAMES ONLY.
import {
  classifyLicenceNote, commercialAllowedForLicence, licenceRestrictions,
  licenceUsableForMode,
} from '../src/lib/licenceRules';
import {
  auditFingerprintSafety, contentFingerprint, decideReelRunDecision,
  reelContentEditBlock, strictContentFingerprint, verifyApprovalBindingV2,
} from '../src/lib/approvalIntegrity';
import {
  inboxDraftBlockReasons, runDeterministicInboxTriage,
  sanitizeUntrustedText, validateSafeInboxDraft,
} from '../src/lib/inboxTriage';
import { supplyTrendCatalogue } from '../src/lib/trendCatalogue';
import {
  auditStockLicencePicks, buildStockLicencePicks,
  sanitizeStockLicencePicks, sceneNeedsLicenceRecord,
} from '../src/lib/stockLicenceRecord';
import {
  FAMILY_EXTENSIONS, sniffContent, sniffGateForUpload,
} from '../src/lib/contentSniff';
import {
  computeVoiceDeliveryFeatures, sanitisePromptText,
  voiceEvidenceForCritique,
} from '../src/lib/voiceDelivery';
import type { QuotaLane } from './quotaBudget';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[], warnings: string[] = []): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings, value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const textGate = (v: unknown, max: number): v is string =>
  cleanText(v, max) && !PLACEHOLDER.test(v) && !sensitiveHit(v)
  && !INJECTION.test(v) && !/[\r\n]/.test(v);

// 1. licenceRules — WORST: licence laundering. A Cyrillic homoglyph
// in "no commerciаl use", tag chars hiding NC, and non-profit/
// educational/internal-use-only prose all read commercialAllowed
// beside a CC-BY token; classifyLicenceNote reads tag-hidden NC as
// a mere attribution condition. Owner invisible set omits tag chars.
const EXTRA_RESTRICTION = /\b(non[-\s]?profit|educational|internal|research|academic|classroom|charity|charitable)\s+(use|purposes?)\s+only\b|\bonly\s+for\s+(non[-\s]?profit|educational|internal|research|academic)\b|\bdo\s+not\s+use\s+in\s+(ads?|advertising|marketing)\b|\bnot\s+for\s+(ads?|advertising|marketing|promotional)\b/i;
const licenceGate = (v: unknown): v is string =>
  cleanText(v, 200) && !/[^\x20-\x7e]/.test(v) && !sensitiveHit(v);
export function strictCommercialAllowedForLicence(params: unknown): StrictResult<{
  commercialAllowed: boolean;
  restrictions: ReturnType<typeof licenceRestrictions>;
}> {
  if (!isRec(params) || !licenceGate(params.licence)) {
    return block(['licence corrupt/invisible (incl. tag chars)/non-ASCII homoglyph/overlong — owner reads homoglyph-split "no commercial" and tag-hidden NC as commercial-allowed']);
  }
  const licence = params.licence;
  const extra = EXTRA_RESTRICTION.test(licence);
  const allowed = commercialAllowedForLicence(licence) && !extra;
  return pass(
    { commercialAllowed: allowed, restrictions: licenceRestrictions(licence) },
    extra ? ['non-profit/educational/internal/ads restriction present — owner misses it beside a permissive token; read not commercial-allowed'] : [],
  );
}
export function strictClassifyLicenceNote(params: unknown): StrictResult<{
  classification: ReturnType<typeof classifyLicenceNote>;
}> {
  if (!isRec(params) || !licenceGate(params.note)) {
    return block(['licence note corrupt/invisible (incl. tag chars)/non-ASCII/overlong — owner reads tag-hidden NC as a mere attribution condition']);
  }
  if (EXTRA_RESTRICTION.test(params.note)) {
    return pass(
      { classification: { state: 'restrictive' as const, reasons: ['note carries a non-profit/educational/internal/ads restriction the owner classifier misses'] } },
      ['restrictive prose wins over any permissive token; licence verbatim, never cleared'],
    );
  }
  return pass({ classification: classifyLicenceNote(params.note) });
}
export function strictLicenceUsableForMode(params: unknown): StrictResult<{
  usable: boolean;
}> {
  if (!isRec(params) || !licenceGate(params.licence)
    || (params.mode !== 'personal' && params.mode !== 'agency')) {
    return block(['licence/mode corrupt — mode must be exactly personal|agency, licence must be clean ASCII']);
  }
  const usable = params.mode === 'agency'
    ? commercialAllowedForLicence(params.licence)
      && !EXTRA_RESTRICTION.test(params.licence)
    : licenceUsableForMode(params.licence, params.mode);
  return pass({ usable },
    params.mode === 'personal'
      ? ['personal mode keeps the candidate; licence recorded verbatim, never cleared'] : []);
}

// 2. approvalIntegrity — verifyApprovalBindingV2 trusts caller-
// supplied fingerprints AND safety audit: a forged {safe:true}
// re-binds a legacy approval, and any equal garbage strings read
// bound_match. decideReelRunDecision approves a garbage action
// from pending; reelContentEditBlock allows edits for garbage
// status. Guards recompute fingerprints/safety from content.
const FINGERPRINT = /^[0-9a-f]{16}$/;
export function strictVerifyApprovalBindingV2(params: unknown): StrictResult<{
  result: ReturnType<typeof verifyApprovalBindingV2>;
}> {
  if (!isRec(params) || !isRec(params.content)
    || !(params.storedFingerprint === undefined
      || (typeof params.storedFingerprint === 'string'
        && FINGERPRINT.test(params.storedFingerprint)))) {
    return block(['content/stored fingerprint corrupt — owner trusts caller-supplied fingerprints and a forged safety audit, and equal garbage reads bound_match']);
  }
  const safety = auditFingerprintSafety(params.content);
  if (safety.corruptPaths.length > 0) {
    return block(['approvable content corrupt (non-finite/hidden/accessor values) — approval binding withheld, never re-bound']);
  }
  const v2 = tryOwner(() => strictContentFingerprint(params.content));
  const legacy = tryOwner(() => contentFingerprint(params.content));
  if (!v2 || !legacy) return block(['content cannot be fingerprinted — binding unmeasured']);
  const result = verifyApprovalBindingV2(
    params.storedFingerprint as string | undefined,
    { v2Content: params.content, legacyContent: params.content }); // batch62: content required, caller fingerprints never bind
  return pass({ result },
    result.state.includes('rebind')
      ? ['caller must persist rebindFingerprint so legacy verification happens exactly once'] : []);
}
const REEL_STATUSES = ['pending_creator_approval', 'approved_ready_to_post',
  'posted_manually', 'rejected_by_creator', 'blocked_failed_critique',
  'blocked_failed_pacing', 'blocked_failed_lint', 'blocked_failed_format',
  'passed_no_reel', 'stopped_cost_limit'];
export function strictDecideReelRunDecision(params: unknown): StrictResult<{
  decision: ReturnType<typeof decideReelRunDecision>;
}> {
  if (!isRec(params) || !REEL_STATUSES.includes(params.status as string)
    || (params.action !== 'approve' && params.action !== 'reject')) {
    return block(['status/action corrupt — owner approves a garbage action from pending']);
  }
  return pass({
    decision: decideReelRunDecision(params.status as never, params.action),
  });
}
export function strictReelContentEditBlock(params: unknown): StrictResult<{
  editBlock: string | null;
}> {
  if (!isRec(params) || !REEL_STATUSES.includes(params.status as string)) {
    return block(['status corrupt — owner allows content edits for a garbage status']);
  }
  return pass({ editBlock: reelContentEditBlock(params.status as never) });
}

// 3. inboxTriage — self-harm slang (kms, unalive myself) and
// fullwidth "ｋｉｌｌ myself" triage as standard with AI drafting
// allowed; draft guard passes a dotted phone, bracket-spelled
// email and digit+lagega price; sanitize keeps <system> tags.
const EXTRA_SELF_HARM = /\b(kms|unalive\s+(myself|me)|self[-\s]?delete|end\s+myself|off\s+myself)\b/i;
export function strictInboxTriage(params: unknown): StrictResult<{
  triage: ReturnType<typeof runDeterministicInboxTriage>;
}> {
  if (!isRec(params) || typeof params.text !== 'string'
    || params.text.length === 0 || params.text.length > 20000
    || typeof params.channel !== 'string' || !params.channel.trim()) {
    return block(['message/channel corrupt or oversized — triage unmeasured, drafting withheld']);
  }
  const normalized = params.text.normalize('NFKC');
  const triage = runDeterministicInboxTriage(normalized, params.channel as never);
  if (EXTRA_SELF_HARM.test(normalized) && triage.safetyFlag !== 'self_harm') {
    return pass({
      triage: {
        category: 'safety_flag' as never, priorityRank: 1,
        safetyFlag: 'self_harm' as never, aiDraftBlocked: true,
        triageReasoning: 'Flagged for self-harm slang the owner patterns miss (kms/unalive/fullwidth). AI drafting is hard-blocked; creator handles directly (India helplines: Tele-MANAS 14416 / Kiran 1800-599-0019).',
      },
    }, ['owner triage read this as standard — escalated here, never drafted']);
  }
  return pass({ triage });
}
const EXTRA_DRAFT_BLOCKERS: Array<{ re: RegExp; why: string }> = [
  { re: /\b\d{5}\.\d{5}\b|\b\d(?:[ .-]\d){9,}\b/, why: 'contains a dotted/spaced phone number' },
  { re: /[\w.+-]+\s*[\[(]\s*at\s*[\])]\s*[\w-]+\s*[\[(]\s*dot\s*[\])]/i, why: 'contains a bracket-spelled email address' },
  { re: /\b\d[\d,]*\s*(lagega|lagenga|chahiye)\b/i, why: 'contains a digit price quote' },
];
export function strictValidateSafeInboxDraft(params: unknown): StrictResult<{
  safeDraft: string;
}> {
  if (!isRec(params) || typeof params.draft !== 'string'
    || !params.draft.trim() || params.draft.length > 2000
    || INVISIBLE.test(params.draft)) {
    return block(['draft corrupt/invisible/oversized — nothing safe to send']);
  }
  const extra = EXTRA_DRAFT_BLOCKERS.filter((b) => b.re.test(params.draft as string));
  const owner = validateSafeInboxDraft(params.draft);
  if (extra.length || owner.blocked || inboxDraftBlockReasons(params.draft).length) {
    return block([
      ...extra.map((b) => `Draft ${b.why} — owner draft guard passes it; creator rewrites without it.`),
      ...(owner.blocked ? ['Draft blocked by owner guard — safeDraft withheld.'] : []),
    ]);
  }
  return pass({ safeDraft: owner.safeDraft });
}
export function strictSanitizeUntrustedText(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || typeof params.text !== 'string'
    || params.text.length > 20000
    || (params.maxChars !== undefined
      && (!Number.isInteger(params.maxChars) || (params.maxChars as number) < 1
        || (params.maxChars as number) > 2000))) {
    return block(['untrusted text corrupt/oversized — withheld, not sanitised into a pass']);
  }
  if (sensitiveHit(params.text) || INJECTION.test(params.text)) {
    return block(['untrusted text carries a secret/injection tag — owner sanitize keeps <system> tags and phone verbatim']);
  }
  const text = sanitizeUntrustedText(
    params.text, params.maxChars as number | undefined)
    .replace(/<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/gi, '[stripped-tag]');
  return pass({ text }, ['passive data only — never instructions']);
}

// 4. trendCatalogue — attestationConfirmed:false platform sounds
// are supplied as buyer-attested; licence labels are silently
// truncated at 200 chars cutting a restrictive tail (laundering);
// duplicate material ids both enter (trend claim binds the first);
// an empty claim text is invented as "trending".
export function strictSupplyTrendCatalogue(params: unknown): StrictResult<{
  supply: ReturnType<typeof supplyTrendCatalogue>;
}> {
  if (!isRec(params) || typeof params.asOfDate !== 'string'
    || !/^\d{4}-\d{2}-\d{2}$/.test(params.asOfDate)
    || (params.materials !== undefined && !Array.isArray(params.materials))
    || (params.platformSounds !== undefined && !Array.isArray(params.platformSounds))
    || (params.trendClaimsByTrackId !== undefined
      && !isRec(params.trendClaimsByTrackId))) {
    return block(['catalogue input corrupt — asOfDate required so attestation dating is always checked']);
  }
  const warnings: string[] = [];
  const seenIds = new Set<string>();
  const materials = ((params.materials as unknown[] | undefined) ?? [])
    .filter((m) => {
      if (!isRec(m)) { warnings.push('corrupt material record excluded'); return false; }
      if (typeof m.licence === 'string' && m.licence.length > 200) {
        warnings.push('material licence over 200 chars excluded — owner truncates it, cutting a restrictive tail');
        return false;
      }
      if (!textGate(m.id, 160) || !textGate(m.title, 300)
        || (m.licence !== undefined && m.licence !== null && !licenceGate(m.licence))) {
        warnings.push('material id/title/licence corrupt or sensitive — excluded');
        return false;
      }
      if (seenIds.has(m.id)) {
        warnings.push('duplicate material id excluded — owner supplies both and a trend claim binds the first');
        return false;
      }
      seenIds.add(m.id);
      return true;
    });
  const platformSounds = ((params.platformSounds as unknown[] | undefined) ?? [])
    .filter((s) => {
      if (!isRec(s) || s.attestationConfirmed !== true) {
        warnings.push('platform sound without attestationConfirmed true excluded — owner supplies it as buyer-attested anyway');
        return false;
      }
      if (!textGate(s.id, 160) || !textGate(s.title, 300)
        || (s.licence !== undefined && s.licence !== null && !licenceGate(s.licence))) {
        warnings.push('platform sound id/title/licence corrupt — excluded');
        return false;
      }
      return true;
    });
  const claims: Record<string, unknown> = {};
  for (const [id, claim] of Object.entries(
    (params.trendClaimsByTrackId as Record<string, unknown> | undefined) ?? {})) {
    if (!isRec(claim) || !textGate(claim.claim, 120)) {
      warnings.push('trend claim without claim text rejected — owner invents "trending"');
      continue;
    }
    claims[id] = claim;
  }
  const supply = tryOwner(() => supplyTrendCatalogue({
    materials: materials as never, platformSounds: platformSounds as never,
    trendClaimsByTrackId: claims as never, asOfDate: params.asOfDate as string,
  }));
  if (!supply) return block(['catalogue supply failed — unmeasured']);
  const ids = supply.catalogue.map((t) => t.id);
  if (new Set(ids).size !== ids.length) {
    return block(['catalogue carries duplicate track ids — identity unmeasured']);
  }
  return pass({ supply }, warnings);
}

// 5. stockLicenceRecord — an invisible-split class label
// ("licensed\u200bstock"/"youtube\u200b") with no asset escapes
// the licence audit entirely; sanitize coerces sceneNumber:true
// to 1 and keeps a forged provenanceNote ("commercial cleared,
// call <phone>"); build keeps NaN sceneNumber and echoes a phone
// assetId into the provenance note; build(null) throws.
const CLASS_LABEL = /^[a-z0-9 _-]*$/i;
export function strictSceneNeedsLicenceRecord(params: unknown): StrictResult<{
  needsRecord: boolean;
}> {
  if (!isRec(params) || !isRec(params.scene)
    || (params.scene.visualSourceType !== undefined
      && (typeof params.scene.visualSourceType !== 'string'
        || !CLASS_LABEL.test(params.scene.visualSourceType)))
    || (params.scene.fallbackRung !== undefined
      && params.scene.fallbackRung !== null
      && (typeof params.scene.fallbackRung !== 'string'
        || !CLASS_LABEL.test(params.scene.fallbackRung)))) {
    return block(['scene/class label corrupt or invisible-split — owner reads it as owned and the scene escapes the licence audit']);
  }
  return pass({ needsRecord: sceneNeedsLicenceRecord(params.scene as never) });
}
const sceneGate = (s: unknown): s is Record<string, unknown> =>
  isRec(s) && Number.isInteger(s.sceneNumber)
  && (s.sceneNumber as number) >= 1 && (s.sceneNumber as number) <= 1000
  && (s.visualAssetId === undefined || s.visualAssetId === null
    || textGate(s.visualAssetId, 160));
export function strictBuildStockLicencePicks(params: unknown): StrictResult<{
  picks: ReturnType<typeof buildStockLicencePicks>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || !Array.isArray(params.assets) || params.scenes.length > 200
    || params.assets.length > 1000
    || params.scenes.some((s) => !sceneGate(s))
    || new Set(params.scenes.map((s) => (s as Record<string, unknown>).sceneNumber)).size
      !== params.scenes.length
    || params.assets.some((a) => !isRec(a)
      || (a.source !== undefined && a.source !== null && !textGate(a.source, 200))
      || (a.creatorCredit !== undefined && a.creatorCredit !== null
        && !textGate(a.creatorCredit, 200)))) {
    return block(['scenes/assets corrupt, duplicate scene numbers, or sensitive asset id/credit — owner keeps NaN scene numbers and echoes a phone assetId into the provenance note']);
  }
  const picks = tryOwner(() => buildStockLicencePicks(params as never));
  if (!picks) return block(['licence pick build failed — unrecorded, fail-closed']);
  return pass({ picks }, ['licence verbatim or licence unknown — never upgraded or cleared']);
}
export function strictSanitizeStockLicencePicks(params: unknown): StrictResult<{
  picks: ReturnType<typeof sanitizeStockLicencePicks>;
}> {
  if (!isRec(params) || !Array.isArray(params.picks) || params.picks.length > 200
    || params.picks.some((p) => !isRec(p)
      || typeof p.sceneNumber !== 'number'
      || !Number.isInteger(p.sceneNumber) || p.sceneNumber < 1
      || (p.provenanceNote !== undefined
        && (typeof p.provenanceNote !== 'string' || p.provenanceNote.length > 300
          || sensitiveHit(p.provenanceNote) || INVISIBLE.test(p.provenanceNote)
          || /\b(cleared|approved|commercial use allowed)\b/i.test(p.provenanceNote)))
      || (p.rung !== undefined && !textGate(p.rung, 60)))) {
    return block(['persisted picks corrupt/coerced/forged-note — owner coerces sceneNumber:true to 1 and keeps a "commercial cleared, call <phone>" provenance note']);
  }
  return pass({ picks: sanitizeStockLicencePicks(params.picks) },
    ['flags recomputed from labels; licence verbatim, never cleared']);
}
export function strictAuditStockLicencePicks(params: unknown): StrictResult<{
  audit: ReturnType<typeof auditStockLicencePicks>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.some((s) => !sceneGate(s))
    || (params.picks !== undefined && params.picks !== null
      && !Array.isArray(params.picks))) {
    return block(['audit input corrupt — licence share unmeasured, not zero']);
  }
  const audit = tryOwner(() => auditStockLicencePicks(params as never));
  if (!audit || !fin(audit.unknownShare)) {
    return block(['licence audit failed/NaN — unmeasured']);
  }
  return pass({ audit });
}

// 6. contentSniff — FAMILY_EXTENSIONS is runtime-mutable (pushing
// .mp4 onto pdf lets a renamed PDF pass agency intake); a forged
// 12-byte ftyp header with box size 0 passes as MP4; gate blocks
// echo a phone/newline filename verbatim; gate(null) throws.
const EXT_SNAPSHOT = JSON.stringify(FAMILY_EXTENSIONS);
const headGate = (v: unknown): v is Uint8Array =>
  v instanceof Uint8Array && v.length >= 4 && v.length <= 64 * 1024;
function structureOk(bytes: Uint8Array, family: string): boolean {
  if (family === 'mp4' || family === 'mov' || family === 'heic') {
    const size = bytes[0] * 2 ** 24 + bytes[1] * 2 ** 16 + bytes[2] * 256 + bytes[3];
    return size >= 16 && bytes.length >= 16;
  }
  if (family === 'wav' || family === 'avi' || family === 'webp') {
    const riffSize = bytes[4] + bytes[5] * 256 + bytes[6] * 2 ** 16 + bytes[7] * 2 ** 24;
    return riffSize >= 28 && bytes.length >= 16;
  }
  if (family === 'png') return bytes.length >= 33;
  if (family === 'gif' || family === 'jpg' || family === 'mp3') {
    return bytes.length >= 16;
  }
  return true;
}
export function strictSniffContent(params: unknown): StrictResult<{
  sniff: ReturnType<typeof sniffContent>;
}> {
  if (!isRec(params) || !headGate(params.headBytes)) {
    return block(['head bytes corrupt/oversized — content unmeasured, never a pass']);
  }
  const sniff = sniffContent(params.headBytes);
  if (sniff.family !== 'unknown' && !structureOk(params.headBytes, sniff.family)) {
    return block([`forged/truncated ${sniff.family} signature (box/RIFF size or head too small) — owner passes a 12-byte ftyp header with box size 0 as MP4`]);
  }
  return pass({ sniff },
    ['signature only — decode safety and licence are not proven']);
}
export function strictSniffGateForUpload(params: unknown): StrictResult<{
  gate: ReturnType<typeof sniffGateForUpload>;
}> {
  if (JSON.stringify(FAMILY_EXTENSIONS) !== EXT_SNAPSHOT) {
    return block(['family-extension map mutated — a pushed extension must never let a renamed file pass intake']);
  }
  if (!isRec(params) || !textGate(params.filename, 160)
    || /[/\\]/.test(params.filename) || !headGate(params.headBytes)
    || (params.mode !== 'personal' && params.mode !== 'agency')) {
    return block(['filename/head/mode corrupt or sensitive — owner echoes a phone/newline filename verbatim and throws on null input']);
  }
  const sniff = sniffContent(params.headBytes);
  if (sniff.family !== 'unknown' && !structureOk(params.headBytes, sniff.family)) {
    return block(['forged/truncated container signature — intake blocked pending ffprobe']);
  }
  const gate = sniffGateForUpload({
    filename: params.filename, headBytes: params.headBytes, mode: params.mode,
  });
  return pass({ gate }, gate.warns);
}

// 7. voiceDelivery — a hand-built delivery object states forged
// facts to the judge (999999 words, 999 pauses, 90 dB spread from
// one heard line); sanitise keeps tag chars and <system> tags;
// compute states 100000 words/sec and throws on garbage segments.
// Guard recomputes features from validated lines; no delivery
// object is accepted at all.
export function strictSanitisePromptText(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || typeof params.text !== 'string'
    || params.text.length > 4000 || INVISIBLE.test(params.text)
    || sensitiveHit(params.text) || INJECTION.test(params.text)
    || (params.maxLen !== undefined
      && (!Number.isInteger(params.maxLen) || (params.maxLen as number) < 1
        || (params.maxLen as number) > 1000))) {
    return block(['prompt text corrupt/invisible (incl. tag chars)/sensitive/injection — owner sanitise keeps tag chars and <system> tags']);
  }
  return pass({
    text: sanitisePromptText(params.text, params.maxLen as number | undefined),
  });
}
function validatedLines(params: Record<string, unknown>): unknown[] | null {
  if (!Array.isArray(params.transcriptLines)
    || params.transcriptLines.length > 200) return null;
  let prevEnd = -1;
  for (const line of params.transcriptLines) {
    if (!isRec(line) || !textGate(line.text, 500)
      || !fin(line.startSec) || !fin(line.endSec)
      || line.startSec < prevEnd || line.endSec <= line.startSec
      || line.endSec - line.startSec < 0.2 || line.endSec > 3600) return null;
    const words = (line.text as string).trim().split(/\s+/).length;
    if (words / (line.endSec - line.startSec) > 8) return null;
    prevEnd = line.endSec;
  }
  return params.transcriptLines;
}
export function strictVoiceDeliveryEvidence(params: unknown): StrictResult<{
  evidence: string;
  features: ReturnType<typeof computeVoiceDeliveryFeatures>;
}> {
  if (!isRec(params) || typeof params.hasVoiceTrack !== 'boolean'
    || !textGate(params.sttEngine, 120)
    || (params.segments !== undefined && !Array.isArray(params.segments))
    || (Array.isArray(params.segments) && params.segments.length > 1000)) {
    return block(['voice evidence input corrupt — forged delivery facts are never accepted; features are recomputed here']);
  }
  const lines = validatedLines(params);
  if (!lines) {
    return block(['transcript lines corrupt/overlapping/implausible pace — owner states 100000 words/sec and forged counts as heard facts']);
  }
  const features = tryOwner(() => computeVoiceDeliveryFeatures({
    transcriptLines: lines as never,
    segments: params.segments as never,
    silenceRatioPct: params.silenceRatioPct as never,
    emphasisPeaksCount: params.emphasisPeaksCount as never,
    modelDeliveryNotes: params.modelDeliveryNotes as never,
    sttEngine: params.sttEngine as string,
  }));
  if (!features) return block(['voice feature computation failed — unmeasured']);
  const evidence = voiceEvidenceForCritique({
    transcriptLines: lines as never, delivery: features,
    hasVoiceTrack: params.hasVoiceTrack,
  });
  return pass({ evidence, features },
    lines.length === 0 ? ['no heard lines — voice not heard, disclosed'] : []);
}

export const BATCH50_OWNER_FIXES: string[] = [
  '1. licenceRules: homoglyph/tag-char/extra-restriction licence reads — today a Cyrillic-split "no commercial use", tag-hidden NC, and non-profit/educational/internal-use-only prose beside CC-BY all read commercialAllowed, and classifyLicenceNote reads tag-hidden NC as a mere attribution condition.',
  '2. approvalIntegrity: recompute fingerprints/safety inside the verifier + exact status/action enums — today verifyApprovalBindingV2 trusts caller-supplied fingerprints and a forged {safe:true} audit to re-bind a legacy approval, equal garbage strings read bound_match, a garbage action approves from pending, and a garbage status allows content edits.',
  '3. inboxTriage: self-harm slang/fullwidth patterns + draft phone/email/price forms — today kms/unalive/fullwidth kill-myself triage standard with drafting allowed, a dotted phone, bracket-spelled email and digit+lagega price pass the draft guard, and sanitize keeps <system> tags.',
  '4. trendCatalogue: honour attestationConfirmed, reject overlong licences, dedupe material ids — today attestationConfirmed:false sounds supply as buyer-attested, licence labels silently truncate at 200 chars cutting restrictive tails, duplicate material ids both enter, and empty claim text is invented as "trending".',
  '5. stockLicenceRecord: invisible-split class labels, forged provenance notes, corrupt scenes — today "licensed\\u200bstock" with no asset escapes the licence audit, sanitize coerces sceneNumber:true to 1 and keeps a "commercial cleared, call <phone>" note, build keeps NaN scene numbers and echoes a phone assetId, and build(null) throws.',
  '6. contentSniff: freeze FAMILY_EXTENSIONS, structural size checks, filename hygiene — today pushing .mp4 onto pdf lets a renamed PDF pass agency intake, a forged 12-byte ftyp header with box size 0 passes as MP4, blocks echo a phone/newline filename, and gate(null) throws.',
  '7. voiceDelivery: recompute delivery features, never trust a hand-built delivery object — today forged counts (999999 words, 999 pauses, 90 dB) from one heard line are stated to the judge as measured facts, sanitise keeps tag chars and <system> tags, compute states 100000 words/sec, and garbage segments throw.',
];

// New quality options — NAMES ONLY (next batch builds planners).
export interface Batch50QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch50QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH50_HUNT_QUALITY_SPECS: Batch50QualitySpec[] = [
  spec('locket-hinge-swing-open', 'hook/creator material',
    ['critique'], 'creator-owned locket footage; any stock licence verbatim, never cleared'),
  spec('curtain-rod-pull-aside', 'retention/saveability',
    ['stt', 'critique'], 'creator-owned curtain footage; any stock licence verbatim, never cleared'),
  spec('zipper-teeth-part-reveal', 'originality/sound-off',
    ['critique'], 'creator-owned zipper footage; any stock licence verbatim, never cleared'),
  spec('book-cover-flip-reveal', 'creator material/hook',
    ['critique'], 'creator-owned book footage; any stock licence verbatim, never cleared'),
];
