// Batch 51 part B — problem hunt guards + new quality option names.
// Hunted fresh (not in batches 40-50 hunt sections, not the batch50
// owners licenceRules/approvalIntegrity/inboxTriage/trendCatalogue/
// stockLicenceRecord/contentSniff/voiceDelivery): humanVoice,
// critiqueRules, trendAttestationStore, apiClient,
// googleChatHelpers, mediaSourcing, llmResilience. Probes were
// in-memory only, fake numbers; no ledger/store/data touched, no
// provider calls. Guards only: owners NOT edited here;
// BATCH51_OWNER_FIXES ranks source fixes. Dry, fail-closed,
// providerCalls 0, publishes false, licence verbatim, approval gate
// untouched. Options are NAMES ONLY.
import { createHash } from 'node:crypto';
import {
  correctRunDisclosure, getHumanVoiceStorageKey, KNOWN_VOICE_PATHS,
  resolveVoiceDisclosure, scriptHashForLines,
  voiceAvailabilityFromProviderStatus,
} from '../src/lib/humanVoice';
import {
  classifyCritiqueOutcome, deriveApprovalStatus,
  evaluateStrangerCritique, shouldPassToday,
} from '../src/lib/critiqueRules';
import {
  deserializeTrendAttestationStore, recordPlatformSound,
  recordTrendClaim, removePlatformSound, serializeTrendAttestationStore,
  TREND_ATTESTATION_STORE_VERSION,
} from '../src/lib/trendAttestationStore';
import {
  ApiRequestError, formatApiErrorForUi, parseApiResponseBody,
} from '../src/lib/apiClient';
import {
  formatReelHandoverForChat, GOOGLE_CHAT_SCOPES, parseGoogleChatError,
} from '../src/lib/googleChatHelpers';
import {
  extractVisualSearchKeywords, formatAssetSourceAndLicence,
  isVideoMediaUrl, MUSIC_EFFECTIVE_DUCK_GAIN_RANGE,
  normalizeLicenceLabel, resolveArrangeDuckEnvelopeGain,
} from '../src/lib/mediaSourcing';
import {
  BACKOFF_DEFAULTS, CircuitBreaker, classifyError, computeBackoffMs,
  parseProviderError,
} from '../src/lib/llmResilience';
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
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const textGate = (v: unknown, max: number): v is string =>
  cleanText(v, max) && !PLACEHOLDER.test(v) && !sensitiveHit(v)
  && !INJECTION.test(v) && !/[\r\n]/.test(v);
const boolGate = (v: unknown): boolean => v === undefined || typeof v === 'boolean';

// 1. humanVoice — WORST: a forged guidedTake (16-hex garbage
// takeSha256, status 'rejected' ignored) evidences a human voice,
// laundering synthetic audio into mixed/human-recorded; the
// exported KNOWN_VOICE_PATHS Set is runtime-mutable (adding
// 'clone_voice' reads no-voice/no-label); script hash joins lines
// with \n so ['a\nb'] collides with ['a','b'] (stale check passes);
// storage key splices ../phone/newline; voiceName accepts a phone;
// provider status 'failed' lowercase / duplicate entries read
// available. Guard demands take bytes whose sha256 matches, a
// current/stale status, and script lines matching the bound hash.
const VOICE_PATHS = ['human_take', 'elevenlabs_paid', 'gemini_tts',
  'edge_tts', 'text_led'];
const KNOWN_SNAPSHOT = JSON.stringify([...KNOWN_VOICE_PATHS].sort());
function guidedProofOk(gt: unknown): boolean {
  if (!isRec(gt) || !textGate(gt.takeId, 120)
    || (gt.status !== 'current' && gt.status !== 'stale')
    || typeof gt.scriptHash !== 'string'
    || !/^script-[0-9a-f]{16}$/.test(gt.scriptHash)
    || typeof gt.takeSha256 !== 'string'
    || !/^[0-9a-f]{64}$/.test(gt.takeSha256)
    || !(gt.takeAudioBytes instanceof Uint8Array)
    || gt.takeAudioBytes.length < 1024
    || gt.takeAudioBytes.length > 10 * 1024 * 1024
    || !Array.isArray(gt.scriptLines) || gt.scriptLines.length === 0
    || gt.scriptLines.length > 200
    || gt.scriptLines.some((l) => !textGate(l, 500)
      || (l as string).includes('\n'))) return false;
  const digest = createHash('sha256').update(gt.takeAudioBytes).digest('hex');
  return digest === gt.takeSha256
    && scriptHashForLines(gt.scriptLines as string[]) === gt.scriptHash;
}
export function strictCorrectRunDisclosure(params: unknown): StrictResult<{
  disclosure: ReturnType<typeof correctRunDisclosure>;
}> {
  if (JSON.stringify([...KNOWN_VOICE_PATHS].sort()) !== KNOWN_SNAPSHOT) {
    return block(['KNOWN_VOICE_PATHS mutated — an added clone path must never read as no-voice/no-label']);
  }
  if (!isRec(params) || !isRec(params.run)) {
    return block(['run corrupt — voice disclosure unmeasured, blocked']);
  }
  const run = params.run;
  if ((run.audioVoicePath !== undefined && run.audioVoicePath !== null
      && !VOICE_PATHS.includes(run.audioVoicePath as string))
    || (run.audioVoiceName !== undefined && run.audioVoiceName !== null
      && (!textGate(run.audioVoiceName, 40)
        || /^\d+$/.test(run.audioVoiceName as string)))
    || (run.audioWavBase64 !== undefined && run.audioWavBase64 !== null
      && typeof run.audioWavBase64 !== 'string')) {
    return block(['voice path/name/audio corrupt — owner accepts a mutated clone path and echoes a phone as the voice name']);
  }
  if (run.guidedTake !== undefined && run.guidedTake !== null
    && !guidedProofOk(run.guidedTake)) {
    return block(['guidedTake unproven (status/sha256/script/bytes) — owner evidences a human voice from 16-hex garbage with status rejected, laundering synthetic audio']);
  }
  const disclosure = tryOwner(() => correctRunDisclosure(run as never));
  if (!disclosure) return block(['disclosure recomputation failed — blocked']);
  return pass({ disclosure },
    disclosure.blocked ? ['voice blocked — do not ship unlabelled'] : []);
}
export function strictResolveVoiceDisclosure(params: unknown): StrictResult<{
  disclosure: ReturnType<typeof resolveVoiceDisclosure>;
}> {
  if (!isRec(params)
    || (params.audioVoicePath !== undefined && params.audioVoicePath !== null
      && !VOICE_PATHS.includes(params.audioVoicePath as string))
    || !boolGate(params.hasHumanTake) || !boolGate(params.hasSyntheticSegments)
    || !boolGate(params.hasAudio)
    || (params.voiceName !== undefined && params.voiceName !== null
      && (!textGate(params.voiceName, 40)
        || /^\d+$/.test(params.voiceName as string)))) {
    return block(['voice disclosure input corrupt — exact paths/booleans only; a phone is not a voice name']);
  }
  return pass({ disclosure: resolveVoiceDisclosure(params as never) });
}
export function strictHumanVoiceStorageKey(params: unknown): StrictResult<{
  key: string;
}> {
  if (!isRec(params) || typeof params.projectId !== 'string'
    || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(params.projectId)) {
    return block(['projectId corrupt — owner splices ../phone/newline into the storage key']);
  }
  return pass({ key: getHumanVoiceStorageKey(params.projectId) });
}
export function strictScriptHashBinding(params: unknown): StrictResult<{
  scriptHash: string; stale: boolean;
}> {
  if (!isRec(params) || !Array.isArray(params.currentLines)
    || params.currentLines.length > 200
    || params.currentLines.some((l) => !textGate(l, 500))
    || (params.boundHash !== undefined && params.boundHash !== null
      && (typeof params.boundHash !== 'string'
        || !/^script-[0-9a-f]{16}$/.test(params.boundHash)))) {
    return block(['script lines/bound hash corrupt — newline-joined lines collide ([a\\nb] = [a,b]) so a stale take reads current']);
  }
  const scriptHash = scriptHashForLines(params.currentLines as string[]);
  return pass({
    scriptHash,
    stale: typeof params.boundHash === 'string' && params.boundHash !== scriptHash,
  }, typeof params.boundHash !== 'string'
    ? ['unbound take — staleness unknown, not current'] : []);
}
export function strictVoiceAvailability(params: unknown): StrictResult<{
  availability: ReturnType<typeof voiceAvailabilityFromProviderStatus>;
}> {
  if (!isRec(params) || !Array.isArray(params.providers)
    || params.providers.length > 100) {
    return block(['provider status corrupt — TTS availability unmeasured, none invented']);
  }
  const ids = params.providers.map((p) => (isRec(p) ? p.id : null));
  if (new Set(ids).size !== ids.length
    || params.providers.some((p) => !isRec(p) || !textGate(p.id, 80)
      || typeof p.configured !== 'boolean'
      || (p.status !== undefined && !textGate(p.status, 40)))) {
    return block(['provider entries duplicate/corrupt — owner reads the first duplicate and lowercase failed as available']);
  }
  const normalized = (params.providers as Array<Record<string, unknown>>)
    .map((p) => ({
      ...p,
      status: typeof p.status === 'string'
        && /^(failed|unavailable|needs key)$/i.test(p.status)
        ? 'Failed' : p.status,
    }));
  return pass({
    availability: voiceAvailabilityFromProviderStatus(normalized),
  });
}

// 2. critiqueRules — Infinity/string/99 scores clamp to a PASS;
// summary/review text echoes phone/injection verbatim; an empty
// council passes today; duplicate pass votes from one role pass;
// garbage truthy strings ('false') derive pending_creator_approval;
// classify reads a forged {PASS,999} as pass; null throws.
const SCORE_FIELDS = ['hook2SecScore', 'soundOffReadabilityScore',
  'voiceAuthenticityScore', 'originalityVsSlopScore', 'audioMatchScore',
  'nightComfortScore'] as const;
const CRITIQUE_TEXT = ['strangerSummary', 'pictureReview', 'soundReview',
  'suggestedFix', 'reviewerModel', 'singleProviderNotice'] as const;
export function strictEvaluateStrangerCritique(params: unknown): StrictResult<{
  critique: ReturnType<typeof evaluateStrangerCritique>;
}> {
  if (!isRec(params)
    || SCORE_FIELDS.some((f) => !fin(params[f])
      || (params[f] as number) < 1 || (params[f] as number) > 10)
    || CRITIQUE_TEXT.some((f) => !textGate(params[f], 1000))) {
    return block(['critique scores/text corrupt — owner clamps Infinity/string/99 to a PASS and echoes phone/injection review text']);
  }
  return pass({ critique: evaluateStrangerCritique(params as never) });
}
export function strictShouldPassToday(params: unknown): StrictResult<{
  decision: ReturnType<typeof shouldPassToday>;
}> {
  if (!isRec(params) || !Array.isArray(params.council)
    || params.council.length === 0 || params.council.length > 20
    || typeof params.strictMode !== 'boolean'
    || params.council.some((c) => !isRec(c)
      || !['Audience Strategist', 'Voice Editor', 'Cold Skeptic']
        .includes(c.role as string)
      || !['make', 'revise', 'pass'].includes(c.stance as string)
      || !textGate(c.argument, 500) || !textGate(c.keyRisk, 500))
    || new Set(params.council.map((c) => (c as Record<string, unknown>).role)).size
      !== params.council.length) {
    return block(['council corrupt/empty/duplicate — owner passes today with no viewpoints and with duplicate votes from one role, echoing arguments']);
  }
  return pass({
    decision: shouldPassToday(params.council as never, params.strictMode),
  });
}
export function strictDeriveApprovalStatus(params: unknown): StrictResult<{
  status: ReturnType<typeof deriveApprovalStatus>;
}> {
  const flags = ['coherencePassed', 'pacingPassed', 'rapidLintPassed',
    'failureFloorPassed', 'scriptGatePassed', 'approvalAuditPassed'];
  if (!isRec(params)
    || (params.critiqueVerdict !== 'PASS' && params.critiqueVerdict !== 'FAIL')
    || flags.some((f) => params[f] !== undefined && params[f] !== null
      && typeof params[f] !== 'boolean')
    || typeof params.coherencePassed !== 'boolean'
    || typeof params.pacingPassed !== 'boolean') {
    return block(['approval inputs corrupt — owner derives pending_creator_approval from truthy "false" strings']);
  }
  return pass({ status: deriveApprovalStatus(params as never) },
    ['advisory derivation only — human approval gate untouched']);
}
export function strictClassifyCritiqueOutcome(params: unknown): StrictResult<{
  outcome: ReturnType<typeof classifyCritiqueOutcome>;
}> {
  if (!isRec(params)
    || (params.verdict !== 'PASS' && params.verdict !== 'FAIL')
    || !fin(params.overallScore) || params.overallScore < 1
    || params.overallScore > 10
    || (params.verdict === 'PASS' && params.overallScore < 7.2)) {
    return block(['critique outcome corrupt/forged — owner reads {PASS,999} as pass']);
  }
  return pass({ outcome: classifyCritiqueOutcome(params as never) });
}

// 3. trendAttestationStore — clearance prose the detector misses
// (free for commercial projects / royalty-free / unlimited
// commercial rights) records with no evidence; licence/title text
// silently truncates at 200/300 cutting a restrictive tail; tag
// chars pass the invisible set; title/attestedBy phone echoes in
// the disclosure; serialize writes a forged autoPublish:true /
// approved store verbatim; remove(null) throws.
const EXTRA_CLEARANCE = /\b(free for commercial|royalty[- ]free|unlimited commercial|commercial (rights|projects?|purposes?)|for commercial (use|projects?)|monetis|monetiz)/i;
const storeGate = (s: unknown): s is Record<string, unknown> =>
  isRec(s) && s.version === TREND_ATTESTATION_STORE_VERSION
  && s.approvalStatus === 'pending_creator_approval'
  && s.autoPublish === false
  && Array.isArray(s.platformSounds) && s.platformSounds.length <= 100
  && isRec(s.trendClaimsByTrackId)
  && Object.keys(s.trendClaimsByTrackId).length <= 100;
const rawLenGate = (v: unknown, max: number): boolean =>
  v === undefined || v === null
  || (typeof v === 'string' && v.length <= max && !INVISIBLE.test(v));
export function strictRecordPlatformSound(params: unknown): StrictResult<{
  result: ReturnType<typeof recordPlatformSound>;
}> {
  if (!isRec(params) || !storeGate(params.store) || !isRec(params.input)
    || !isRec(params.opts) || !textGate(params.opts.asOfDate, 10)) {
    return block(['store/input corrupt — attestation unmeasured, nothing recorded']);
  }
  const input = params.input;
  const caps: Array<[string, number]> = [['id', 160], ['title', 300],
    ['artist', 200], ['platform', 80], ['attestedBy', 120], ['licence', 200]];
  if (caps.some(([f, max]) => !rawLenGate(input[f], max))
    || ['title', 'platform', 'attestedBy'].some((f) => !textGate(input[f], 300))
    || (input.licence !== undefined && input.licence !== null
      && input.licence !== '' && !textGate(input.licence, 200))) {
    return block(['sound fields corrupt/overlong/sensitive — owner truncates licence/title cutting restrictive tails, accepts tag chars, and echoes a phone title/attester']);
  }
  if (typeof input.licence === 'string' && EXTRA_CLEARANCE.test(input.licence)
    && !(typeof input.licenceEvidenceUrl === 'string'
      && /^https:\/\/[^\s@]+$/.test(input.licenceEvidenceUrl)
      && !sensitiveHit(input.licenceEvidenceUrl))) {
    return block(['licence claims commercial clearance the owner detector misses (free for commercial/royalty-free/unlimited) with no https evidence — never cleared here']);
  }
  const result = tryOwner(() => recordPlatformSound(
    params.store as never, input as never, params.opts as never));
  if (!result) return block(['attestation recording failed — nothing recorded']);
  return pass({ result }, ['licence verbatim, never cleared; approval gate on']);
}
export function strictRecordTrendClaim(params: unknown): StrictResult<{
  result: ReturnType<typeof recordTrendClaim>;
}> {
  if (!isRec(params) || !storeGate(params.store) || !isRec(params.input)
    || !isRec(params.opts) || !textGate(params.opts.asOfDate, 10)
    || !Array.isArray(params.opts.knownTrackIds)
    || params.opts.knownTrackIds.length > 1000
    || params.opts.knownTrackIds.some((id) => !textGate(id, 160))) {
    return block(['store/claim input corrupt — claim unmeasured, nothing recorded']);
  }
  const input = params.input;
  const caps: Array<[string, number]> = [['trackId', 160], ['claim', 120],
    ['source', 200], ['platform', 80], ['metric', 160]];
  if (caps.some(([f, max]) => !rawLenGate(input[f], max))
    || ['trackId', 'claim', 'source', 'platform'].some((f) => !textGate(input[f], 200))) {
    return block(['claim fields corrupt/overlong/sensitive — owner truncates claim/source and echoes them into the disclosure']);
  }
  const result = tryOwner(() => recordTrendClaim(
    params.store as never, input as never, params.opts as never));
  if (!result) return block(['trend claim recording failed — nothing recorded']);
  return pass({ result });
}
export function strictSerializeTrendStore(params: unknown): StrictResult<{
  serialized: string;
}> {
  if (!isRec(params) || !storeGate(params.store)) {
    return block(['store corrupt/forged — owner serializes autoPublish:true and an approved status verbatim']);
  }
  const roundTrip = deserializeTrendAttestationStore(
    serializeTrendAttestationStore(params.store as never),
    { asOfDate: typeof params.asOfDate === 'string' ? params.asOfDate : undefined });
  if (roundTrip.store.platformSounds.length
      !== (params.store.platformSounds as unknown[]).length
    || Object.keys(roundTrip.store.trendClaimsByTrackId).length
      !== Object.keys(params.store.trendClaimsByTrackId as object).length) {
    return block(['store entries do not survive sanitize-on-load — forged/corrupt entries withheld, not persisted']);
  }
  return pass({ serialized: serializeTrendAttestationStore(roundTrip.store) });
}
export function strictRemovePlatformSound(params: unknown): StrictResult<{
  store: ReturnType<typeof removePlatformSound>;
}> {
  if (!isRec(params) || !storeGate(params.store) || !textGate(params.id, 160)) {
    return block(['store/id corrupt — owner throws on a null store']);
  }
  return pass({
    store: removePlatformSound(params.store as never, params.id),
  });
}

// 4. apiClient — JSON null/123 reads okJson with the scalar as the
// error payload; non-JSON detail echoes phone/password verbatim;
// formatApiErrorForUi echoes plainMessage/detail/nextStep and
// renders retryAfterSec Infinity as "~Infinityh NaNm"; a plain
// Error message echoes secrets.
const STATUS = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 100 && (v as number) <= 599;
export function strictParseApiResponseBody(params: unknown): StrictResult<{
  parsed: ReturnType<typeof parseApiResponseBody>;
}> {
  if (!isRec(params) || typeof params.rawText !== 'string'
    || params.rawText.length > 2_000_000 || !STATUS(params.status)) {
    return block(['response body/status corrupt — owner echoes a phone/password detail snippet and accepts a NaN status']);
  }
  const parsed = parseApiResponseBody(params.rawText, params.status);
  if (parsed.okJson && !isRec(parsed.data) && !Array.isArray(parsed.data)) {
    return block(['JSON scalar/null body — owner reads it as okJson with the scalar as error payload; shape unmeasured']);
  }
  if (parsed.errorPayload && isRec(parsed.errorPayload)
    && typeof parsed.errorPayload.detail === 'string'
    && (sensitiveHit(parsed.errorPayload.detail)
      || INJECTION.test(parsed.errorPayload.detail))) {
    return pass({
      parsed: { ...parsed, errorPayload: { ...parsed.errorPayload, detail: undefined } },
    }, ['sensitive/injection detail snippet withheld — owner echoes it verbatim']);
  }
  return pass({ parsed });
}
export function strictFormatApiErrorForUi(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || !(params.error instanceof Error)) {
    return block(['error corrupt — nothing safe to format']);
  }
  const err = params.error;
  if (err instanceof ApiRequestError) {
    const fields = [err.stage, err.code, err.provider, err.model,
      err.plainMessage, err.nextStep, err.detail];
    if (!STATUS(err.status) && err.status !== 0
      || fields.some((f) => f !== undefined && !textGate(f, 500))
      || (err.retryAfterSec !== undefined
        && (!fin(err.retryAfterSec) || err.retryAfterSec < 0
          || err.retryAfterSec > 86_400))) {
      return block(['api error fields corrupt/sensitive — owner echoes phone/otp/injection and renders Infinity retry as ~Infinityh NaNm']);
    }
  } else if (!textGate(err.message, 500)) {
    return block(['error message sensitive/injection — owner echoes it verbatim']);
  }
  return pass({ text: formatApiErrorForUi(err) });
}

// 5. googleChatHelpers — handover states forged facts (999/10,
// banana status, "None required" disclosure, licence cleared) and
// echoes phone/injection/newline-forged lines from handle/title/
// caption; error parse echoes the raw provider message; the scopes
// array is runtime-mutable; null run throws.
const SCOPES_SNAPSHOT = JSON.stringify(GOOGLE_CHAT_SCOPES);
const REEL_STATUSES = ['pending_creator_approval', 'approved_ready_to_post',
  'posted_manually', 'rejected_by_creator', 'blocked_failed_critique',
  'blocked_failed_pacing', 'blocked_failed_lint', 'blocked_failed_format',
  'passed_no_reel', 'stopped_cost_limit'];
export function strictParseGoogleChatError(params: unknown): StrictResult<{
  parsed: ReturnType<typeof parseGoogleChatError>;
}> {
  if (JSON.stringify(GOOGLE_CHAT_SCOPES) !== SCOPES_SNAPSHOT) {
    return block(['GOOGLE_CHAT_SCOPES mutated — a pushed scope must never widen chat access']);
  }
  if (!isRec(params) || !STATUS(params.status)
    || typeof params.rawBody !== 'string' || params.rawBody.length > 20_000
    || typeof params.projectId !== 'string'
    || !/^[a-z][a-z0-9-]{4,29}$/.test(params.projectId)) {
    return block(['chat error input corrupt — owner echoes the raw provider message and accepts any project id']);
  }
  const parsed = parseGoogleChatError(
    params.status, params.rawBody, params.projectId);
  if (sensitiveHit(parsed.message) || INJECTION.test(parsed.message)
    || INVISIBLE.test(parsed.message)) {
    return pass({
      parsed: { ...parsed, message: `Google Chat API error (HTTP ${params.status}).` },
    }, ['provider message withheld — owner echoes phone/api-key text verbatim']);
  }
  return pass({ parsed });
}
export function strictFormatReelHandoverForChat(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || !textGate(params.handle, 80) || !isRec(params.run)) {
    return block(['handle/run corrupt — owner throws on a null run and echoes a phone handle']);
  }
  const run = params.run;
  const captions = run.captionOptions;
  if (!textGate(run.title, 200) || !textGate(run.recommendedFormat, 80)
    || !textGate(run.suggestedPostTimeIst, 80)
    || !REEL_STATUSES.includes(run.approvalStatus as string)
    || !textGate(run.audioTrackNote, 300)
    || !Array.isArray(captions) || captions.length > 20
    || captions.some((c) => !isRec(c) || !textGate(c.id, 80)
      || !textGate(c.text, 1000))
    || (run.critique !== undefined && run.critique !== null
      && (!isRec(run.critique)
        || (run.critique.verdict !== 'PASS' && run.critique.verdict !== 'FAIL')
        || !fin(run.critique.overallScore)
        || run.critique.overallScore < 1 || run.critique.overallScore > 10))
    || (run.aiDisclosure !== undefined && run.aiDisclosure !== null
      && (!isRec(run.aiDisclosure)
        || !textGate(run.aiDisclosure.disclosureText, 500)))) {
    return block(['run facts corrupt/forged — owner states 999/10, a banana status and "None required" disclosure, echoing phone/injection caption lines']);
  }
  const text = tryOwner(() => formatReelHandoverForChat(
    params.handle as string, run as never));
  if (!text) return block(['handover formatting failed — withheld']);
  return pass({ text },
    ['handover only — auto-publish OFF, creator approves manually']);
}

// 6. mediaSourcing — licence version text launders ("by" +
// "4.0 no commercial use call <phone>" ships as the label; "cc0" +
// forged version reads Public Domain); source/credit/licence echo
// phone/injection/"commercial cleared"; keyword extraction keeps
// injection words for stock search; isVideoMediaUrl trusts a
// data:video/ prefix and any video/* mime; the duck-gain range
// tuple is runtime-mutable; garbage hasVoice/renderGain stated.
const RANGE_SNAPSHOT = JSON.stringify(MUSIC_EFFECTIVE_DUCK_GAIN_RANGE);
const LICENCE_VERSION = /^\d+(\.\d+)?$/;
export function strictNormalizeLicenceLabel(params: unknown): StrictResult<{
  label: string;
}> {
  if (!isRec(params)
    || (params.rawLicence !== undefined && params.rawLicence !== null
      && !textGate(params.rawLicence, 200))
    || (params.licenseVersion !== undefined && params.licenseVersion !== null
      && (typeof params.licenseVersion !== 'string'
        || !LICENCE_VERSION.test(params.licenseVersion)))) {
    return block(['licence/version corrupt — owner splices "no commercial use call <phone>" into a CC-BY label and a forged version into CC0 Public Domain']);
  }
  return pass({
    label: normalizeLicenceLabel(
      params.rawLicence as string | undefined,
      params.licenseVersion as string | undefined),
  }, ['licence verbatim or licence unknown — never cleared']);
}
export function strictFormatAssetSourceAndLicence(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || !isRec(params.asset)
    || ['source', 'licence', 'creatorCredit'].some((f) =>
      (params.asset as Record<string, unknown>)[f] !== undefined
      && (params.asset as Record<string, unknown>)[f] !== null
      && !textGate((params.asset as Record<string, unknown>)[f], 300))
    || (typeof (params.asset as Record<string, unknown>).licence === 'string'
      && /\b(cleared|commercial use allowed)\b/i.test(
        (params.asset as Record<string, unknown>).licence as string))) {
    return block(['asset provenance corrupt/forged — owner echoes phone/injection and a "commercial cleared" licence']);
  }
  return pass({
    text: formatAssetSourceAndLicence(params.asset as never),
  }, ['licence verbatim, never cleared']);
}
export function strictExtractVisualSearchKeywords(params: unknown): StrictResult<{
  keywords: string;
}> {
  if (!isRec(params)
    || (params.visualDescription !== undefined
      && !textGate(params.visualDescription, 500))
    || (params.reelTitle !== undefined && !textGate(params.reelTitle, 200))) {
    return block(['visual description/title corrupt — owner keeps phone-adjacent and injection words as stock search keywords']);
  }
  return pass({
    keywords: extractVisualSearchKeywords(
      params.visualDescription as string | undefined,
      params.reelTitle as string | undefined),
  });
}
export function strictIsVideoMediaUrl(params: unknown): StrictResult<{
  isVideo: boolean;
}> {
  if (!isRec(params)
    || (params.mediaUrl !== undefined && params.mediaUrl !== null
      && (typeof params.mediaUrl !== 'string' || params.mediaUrl.length > 2048
        || INVISIBLE.test(params.mediaUrl) || sensitiveHit(params.mediaUrl)))
    || (params.mimeType !== undefined && params.mimeType !== null
      && (typeof params.mimeType !== 'string'
        || !/^[a-z]+\/[a-z0-9.+-]+$/i.test(params.mimeType)))) {
    return block(['media url/mime corrupt — owner trusts any data:video/ prefix and any video/* mime label']);
  }
  const url = params.mediaUrl as string | null | undefined;
  if (typeof url === 'string' && /^data:/i.test(url)) {
    return block(['data: URL media — a forged data:video/ prefix is not a measured video asset']);
  }
  const mime = typeof params.mimeType === 'string'
    ? params.mimeType.toLowerCase() : null;
  if (mime?.startsWith('video/')
    && !['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v'].includes(mime)) {
    return pass({ isVideo: false },
      ['unrecognised video mime label — not counted as video']);
  }
  return pass({
    isVideo: isVideoMediaUrl(url, params.mimeType as string | undefined),
  }, ['extension/mime only — content sniff and licence not proven']);
}
export function strictResolveDuckEnvelopeGain(params: unknown): StrictResult<{
  resolution: ReturnType<typeof resolveArrangeDuckEnvelopeGain>;
}> {
  if (JSON.stringify(MUSIC_EFFECTIVE_DUCK_GAIN_RANGE) !== RANGE_SNAPSHOT) {
    return block(['duck-gain range mutated — a lowered floor must never read an out-of-range bed as in range']);
  }
  if (!isRec(params) || typeof params.hasVoice !== 'boolean'
    || (params.renderGain !== undefined && params.renderGain !== null
      && (!fin(params.renderGain) || params.renderGain <= 0
        || params.renderGain > 1))
    || (params.targetEffectiveGain !== undefined
      && (!fin(params.targetEffectiveGain)
        || params.targetEffectiveGain <= 0 || params.targetEffectiveGain > 1))) {
    return block(['ducking input corrupt — owner states garbage hasVoice and a 999 render gain as measured facts']);
  }
  return pass({
    resolution: resolveArrangeDuckEnvelopeGain(params as never),
  });
}

// 7. llmResilience — embedded JSON in an untrusted error message
// overrides the real status (401 auth text + {"error":{"code":
// 503}} classifies retry, burning quota); detail echoes phone;
// a NaN failureThreshold breaker never opens and NaN cooldown
// half-opens immediately; BACKOFF_DEFAULTS is runtime-mutable;
// classify trusts a "timed out after" phrase over a 401.
const DEFAULTS_SNAPSHOT = JSON.stringify(BACKOFF_DEFAULTS);
export function strictParseProviderError(params: unknown): StrictResult<{
  info: ReturnType<typeof parseProviderError>;
  errorClass: ReturnType<typeof classifyError>;
}> {
  if (!isRec(params) || !(params.error instanceof Error)
    || params.error.message.length > 20_000
    || INVISIBLE.test(params.error.message)) {
    return block(['provider error corrupt — classification unmeasured, never retry']);
  }
  const err = params.error as Error & { status?: unknown; code?: unknown };
  const declared = STATUS(err.status) ? err.status : null;
  const info = parseProviderError(err);
  if (declared !== null && info.status !== declared) {
    return block(['embedded JSON overrode the declared status — owner reclassifies a 401 as a retryable 503 from untrusted message text']);
  }
  if (declared === null && /\{[\s\S]*"error"[\s\S]*\}/.test(err.message)) {
    return block(['status only from embedded JSON in message text — untrusted, never a retry signal']);
  }
  if (sensitiveHit(info.detail) || INJECTION.test(info.detail)) {
    return pass({
      info: { ...info, message: 'provider error (detail withheld)',
        detail: 'provider error (detail withheld)' },
      errorClass: classifyError(info),
    }, ['provider detail withheld — owner echoes phone/secret text']);
  }
  return pass({ info, errorClass: classifyError(info) });
}
export function strictClassifyProviderError(params: unknown): StrictResult<{
  errorClass: ReturnType<typeof classifyError>;
}> {
  if (!isRec(params) || !STATUS(params.status)
    || typeof params.code !== 'string' || params.code.length > 80
    || typeof params.message !== 'string' || params.message.length > 2000) {
    return block(['error info corrupt — owner classifies a string status/lowercase code as never_retry and a timeout phrase over a 401']);
  }
  if ([400, 401, 402, 403, 404].includes(params.status)) {
    return pass({ errorClass: 'never_retry' },
      ['auth/client status wins over any timeout phrase in the message']);
  }
  return pass({
    errorClass: classifyError({
      status: params.status,
      code: params.code.toUpperCase(),
      message: params.message,
    }),
  });
}
export function strictCircuitBreaker(params: unknown): StrictResult<{
  breaker: CircuitBreaker;
}> {
  if (!isRec(params)
    || (params.failureThreshold !== undefined
      && (!Number.isInteger(params.failureThreshold)
        || (params.failureThreshold as number) < 1
        || (params.failureThreshold as number) > 100))
    || (params.windowMs !== undefined
      && (!fin(params.windowMs) || params.windowMs < 1000
        || params.windowMs > 3_600_000))
    || (params.cooldownMs !== undefined
      && (!fin(params.cooldownMs) || params.cooldownMs < 1000
        || params.cooldownMs > 3_600_000))) {
    return block(['breaker options corrupt — a NaN threshold never opens and a NaN cooldown half-opens immediately, hammering the provider']);
  }
  return pass({ breaker: new CircuitBreaker(params as never) });
}
export function strictComputeBackoffMs(params: unknown): StrictResult<{
  ms: number;
}> {
  if (JSON.stringify(BACKOFF_DEFAULTS) !== DEFAULTS_SNAPSHOT) {
    return block(['BACKOFF_DEFAULTS mutated — corrupt-input fallbacks must never shrink toward a 0ms retry']);
  }
  if (!isRec(params) || !Number.isInteger(params.retryNumber)
    || (params.retryNumber as number) < 1
    || (params.retryNumber as number) > 10
    || (params.retryAfterSec !== undefined
      && (!fin(params.retryAfterSec) || params.retryAfterSec < 0
        || params.retryAfterSec > 3600))) {
    return block(['backoff input corrupt — retry timing unmeasured, no hammering']);
  }
  const ms = computeBackoffMs(params.retryNumber as number, {
    retryAfterSec: params.retryAfterSec as number | undefined,
    rng: () => 1,
  });
  if (!fin(ms) || ms < 50) return block(['backoff result corrupt — withheld']);
  return pass({ ms });
}

export const BATCH51_OWNER_FIXES: string[] = [
  '1. humanVoice: prove guided takes (bytes+sha256+status+script), freeze KNOWN_VOICE_PATHS, length-prefix script hash — today a forged guidedTake with 16-hex garbage and status rejected evidences a human voice laundering synthetic audio, adding clone_voice to the mutable path set reads no-voice/no-label, [a\\nb] collides with [a,b] in the script hash, the storage key splices ../phone/newline, a phone passes as voiceName, and lowercase failed/duplicate provider entries read TTS available.',
  '2. critiqueRules: exact finite 1-10 scores, non-empty unique council, exact booleans — today Infinity/string/99 scores clamp to PASS with phone/injection review text echoed, an empty council passes today, duplicate pass votes from one role pass, truthy "false" strings derive pending_creator_approval, {PASS,999} classifies pass, and null throws.',
  '3. trendAttestationStore: widen clearance detection, reject overlong/tag-char/sensitive fields, validate on serialize — today free-for-commercial/royalty-free/unlimited-commercial licence prose records with no evidence, licence/title truncate cutting restrictive tails, tag chars pass, a phone title/attester echoes in the disclosure, serialize writes forged autoPublish:true/approved verbatim, and remove(null) throws.',
  '4. apiClient: object-only JSON bodies, redact detail/message fields, bound retryAfterSec — today JSON null/123 reads okJson with the scalar as error payload, non-JSON detail echoes phone/password, formatApiErrorForUi echoes plainMessage/detail/nextStep and renders Infinity retry as ~Infinityh NaNm, and a plain Error message echoes secrets.',
  '5. googleChatHelpers: validate run facts before handover, redact provider messages, freeze scopes — today the handover states 999/10, a banana status, licence cleared and "None required" disclosure while echoing phone/injection/newline-forged handle/title/caption lines, error parse echoes the raw provider message, GOOGLE_CHAT_SCOPES is runtime-mutable, and a null run throws.',
  '6. mediaSourcing: strict licence version, provenance hygiene, freeze duck range, distrust data:/mime labels — today "by" plus "4.0 no commercial use call <phone>" ships as the licence label, a forged cc0 version reads Public Domain, source/credit echo phone/injection/commercial-cleared, injection words become stock keywords, any data:video/ prefix or video/* mime counts as video, the duck-gain range tuple is mutable, and garbage hasVoice/renderGain 999 are stated as facts.',
  '7. llmResilience: never let embedded JSON override declared status, validate breaker options, freeze backoff defaults — today untrusted message JSON reclassifies a 401 as retryable 503 burning quota, detail echoes phone text, a NaN failureThreshold breaker never opens, NaN cooldown half-opens immediately, BACKOFF_DEFAULTS is runtime-mutable, and a timeout phrase outranks a 401.',
];

// New quality options — NAMES ONLY (next batch builds planners).
export interface Batch51QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch51QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH51_HUNT_QUALITY_SPECS: Batch51QualitySpec[] = [
  spec('envelope-flap-lift-reveal', 'hook/creator material',
    ['critique'], 'creator-owned envelope footage; any stock licence verbatim, never cleared'),
  spec('kettle-lid-steam-burst', 'retention/saveability',
    ['stt', 'critique'], 'creator-owned kettle footage; any stock licence verbatim, never cleared'),
  spec('umbrella-canopy-pop-open', 'originality/sound-off',
    ['critique'], 'creator-owned umbrella footage; any stock licence verbatim, never cleared'),
  spec('drawer-slide-proof-pull', 'creator material/hook',
    ['critique'], 'creator-owned drawer footage; any stock licence verbatim, never cleared'),
];
