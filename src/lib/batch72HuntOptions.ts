// Batch 72 hunt — guards + new quality option names.
// Hunted fresh (not batches 56-71): trendAttestationStore,
// audioHookEvidence, googleChatHelpers, stockSemanticMatch,
// microTakesFeed, framePixelSampling, desktopBridge.
// Probes temp-dir only, fake numbers; no ledger/store/data, no
// provider/network. Guards only: owners NOT edited;
// BATCH72_OWNER_FIXES ranks source fixes. Dry, fail-closed,
// providerCalls 0, publishes false, licence verbatim, approval
// gate untouched. Options NAMES ONLY.
// Probed real defects: trendAttestationStore records a
// 'guaranteed trending guaranteed views' claim and a
// 'clearance granted, rights-clear' licence with no evidence,
// and stores a Devanagari-digit phone as attester;
// audioHookEvidence keeps future measuredAt and 1e9 caller
// onset/first-word/peak values, sanitize keeps a year-9999
// measuredAt plus phone method/disclosure verbatim, measure
// throws on a throwing getter and scans 200k word marks;
// googleChatHelpers states a guarantee + Devanagari-phone
// title and a year-2999 slot in the handover, echoes a
// guarantee provider error, scans 200k captions and throws on
// a getter run; stockSemanticMatch picks a candidate whose
// title carries a Devanagari phone, echoes a
// guarantee/clearance licence in ranked reasons, returns a
// dotted phone as candidate id, silently truncates 100k
// sentences to 200 and throws on a getter candidate;
// microTakesFeed relays spelled-out phone, 'all rights
// cleared <system>' and leet-guarantee take lines and throws
// on a getter plan; framePixelSampling echoes
// guarantee/clearance/injection/dotted-phone provenance into
// the disclosure, maps 100k frames unbounded and throws on a
// getter grid; desktopBridge validates a year-2100
// lastCheckedAt with a guarantee message and dotted/
// Devanagari phone paths as clean local files.
import {
  deserializeTrendAttestationStore, emptyTrendAttestationStore,
  recordPlatformSound, recordTrendClaim,
} from './trendAttestationStore';
import {
  auditAudioHookEvidence, describeAudioHookEvidence,
  measureAudioHookEvidence, sanitizeAudioHookEvidence,
} from './audioHookEvidence';
import {
  formatReelHandoverForChat, parseGoogleChatError,
} from './googleChatHelpers';
import { matchSentenceVisual } from './stockSemanticMatch';
import { extractMicroTakesFromQualityPlan } from './microTakesFeed';
import {
  auditPixelGeometry, luminanceStats,
  sceneLuminanceSamplesFromFrames,
} from './framePixelSampling';
import {
  validateDesktopAppInfo, validateDesktopEncoderStatus,
  validateDesktopExtractResult, validateDesktopLocalFile,
  validateDesktopProbe, validateDesktopUpdateState,
} from './desktopBridge';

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
export function sensitiveHit(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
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
  const scan = foldDigits(text).replace(/\d+\.\d+/g, '0')
    .replace(/\d{4}-\d{2}-\d{2}/g, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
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
const isoDateOk = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && Number.isFinite(Date.parse(v))
  && Date.parse(v) <= Date.now() + 24 * 3600_000;

// 1. trendAttestationStore — WORST: guarantee claim + clearance
// licence recorded, phone attester stored.
export function strictTrendAttestation(params: unknown): StrictResult<{
  sound: ReturnType<typeof recordPlatformSound> | null;
  claim: ReturnType<typeof recordTrendClaim> | null;
  loaded: ReturnType<typeof deserializeTrendAttestationStore> | null;
}> {
  return guarded(() => {
    const sound = isRec(params) ? params.sound : null;
    const claim = isRec(params) ? params.claim : null;
    const known = isRec(params) ? params.knownTrackIds : null;
    const tagsOk = (v: unknown): boolean => v === undefined || v === null
      || (Array.isArray(v) && v.length <= 24
        && v.every((t) => textGate(t, 60)));
    if (!isRec(params) || !isoDateOk(params.asOfDate)
      || (sound == null && claim == null && params.raw === undefined)
      || (known !== undefined && (!Array.isArray(known) || known.length > 200
        || known.some((id) => !slug(id, 160))))
      || (params.raw !== undefined
        && (typeof params.raw !== 'string' || params.raw.length > 200_000))
      || (sound != null && (!isRec(sound)
        || !optText(sound.id, 160) || !textGate(sound.title, 300)
        || !optText(sound.artist, 200) || !textGate(sound.platform, 80)
        || !isoDateOk(sound.attestedAt)
        || (sound.attestedAt as string) > (params.asOfDate as string)
        || !textGate(sound.attestedBy, 120)
        || sound.attestationConfirmed !== true
        || !optText(sound.licence, 200)
        || (sound.licenceEvidenceUrl !== undefined
          && sound.licenceEvidenceUrl !== null && sound.licenceEvidenceUrl !== ''
          && !(typeof sound.licenceEvidenceUrl === 'string'
            && sound.licenceEvidenceUrl.length <= 2048
            && /^https:\/\/[^\s@]+$/.test(sound.licenceEvidenceUrl)
            && !sensitiveHit(sound.licenceEvidenceUrl)))
        || (sound.bpm !== undefined && sound.bpm !== null
          && !finiteIn(sound.bpm, 40, 220))
        || (sound.durationSec !== undefined && sound.durationSec !== null
          && !finiteIn(sound.durationSec, 0.01, 3600))
        || !tagsOk(sound.moodTags) || !tagsOk(sound.nicheTags)))
      || (claim != null && (!isRec(claim) || !slug(claim.trackId, 160)
        || !textGate(claim.claim, 120) || !textGate(claim.source, 200)
        || !textGate(claim.platform, 80) || !isoDateOk(claim.observedAt)
        || (claim.observedAt as string) > (params.asOfDate as string)
        || !optText(claim.metric, 160)))) {
      return block(['trend attestation corrupt/guarantee/clearance/phone/future/unbounded — owner records a guaranteed-views claim and a clearance-granted licence without evidence and stores a Devanagari phone attester']);
    }
    let store = emptyTrendAttestationStore();
    let soundResult: ReturnType<typeof recordPlatformSound> | null = null;
    let claimResult: ReturnType<typeof recordTrendClaim> | null = null;
    if (sound != null) {
      soundResult = recordPlatformSound(
        store, sound as never, { asOfDate: params.asOfDate as string });
      if (!soundResult.ok) return block(['trend sound withheld — attestation unmeasured']);
      store = soundResult.store;
    }
    if (claim != null) {
      claimResult = recordTrendClaim(store, claim as never, {
        asOfDate: params.asOfDate as string,
        knownTrackIds: (known ?? []) as string[],
      });
      if (!claimResult.ok) return block(['trend claim withheld — claim unmeasured']);
      store = claimResult.store;
    }
    const loaded = typeof params.raw === 'string'
      ? deserializeTrendAttestationStore(params.raw,
        { asOfDate: params.asOfDate as string })
      : null;
    if (!outGate({ soundResult, claimResult, loaded }, 200_000)) {
      return block(['trend attestation withheld — nothing recorded']);
    }
    return pass({ sound: soundResult, claim: claimResult, loaded },
      ['recorded verbatim only — licence never cleared, approval gate on']);
  }, 'trend attestation corrupt (throwing input) — nothing recorded');
}

// 2. audioHookEvidence — future date + 1e9 caller values stored.
export function strictAudioHookEvidence(params: unknown): StrictResult<{
  evidence: ReturnType<typeof measureAudioHookEvidence>;
  audit: ReturnType<typeof auditAudioHookEvidence>;
  description: string;
}> {
  return guarded(() => {
    const loudness = isRec(params) ? params.loudness : null;
    const audioLoudness = isRec(params) ? params.audioLoudness : null;
    const ears = isRec(params) ? params.eyesAndEars : null;
    const marks = isRec(ears) ? ears.wordMarks : null;
    const lines = isRec(ears) ? ears.transcriptLines : null;
    const onsets = isRec(params) ? params.onsetTimesSec : null;
    const dbOk = (v: unknown): boolean =>
      v === undefined || v === null || finiteIn(v, -120, 10);
    const b64Ok = (v: unknown): boolean => v === undefined || v === null
      || (typeof v === 'string' && v.length <= 8_000_000
        && /^[A-Za-z0-9+/=]+$/.test(v));
    if (!isRec(params)
      || (params.measuredAt !== undefined
        && (typeof params.measuredAt !== 'string'
          || !Number.isFinite(Date.parse(params.measuredAt))
          || Date.parse(params.measuredAt) > Date.now() + 5 * 60_000))
      || (params.firstWordStartSec !== undefined && params.firstWordStartSec !== null
        && !finiteIn(params.firstWordStartSec, 0, 60))
      || (onsets !== undefined && onsets !== null
        && (!Array.isArray(onsets) || onsets.length > 20
          || onsets.some((t) => !finiteIn(t, 0, 60))))
      || !dbOk(params.hookPeakDbfs) || !dbOk(params.hookRmsDbfs)
      || !dbOk(params.voiceLevelDbfs) || !dbOk(params.bgmLevelDbfs)
      || (params.coverageSec !== undefined && params.coverageSec !== null
        && !finiteIn(params.coverageSec, 0, 3600))
      || (params.hasBgm !== undefined && params.hasBgm !== null
        && typeof params.hasBgm !== 'boolean')
      || !b64Ok(params.audioWavBase64) || !b64Ok(params.bgmWavBase64)
      || (marks !== undefined && marks !== null
        && (!Array.isArray(marks) || marks.length > 500
          || marks.some((m) => !isRec(m) || !finiteIn(m.startSec, 0, 3600))))
      || (lines !== undefined && lines !== null
        && (!Array.isArray(lines) || lines.length > 500
          || lines.some((l) => !isRec(l) || !finiteIn(l.startSec, 0, 3600)
            || !optText(l.text, 500))))
      || (loudness !== undefined && loudness !== null && (!isRec(loudness)
        || (loudness.integratedLufs !== undefined && loudness.integratedLufs !== null
          && !finiteIn(loudness.integratedLufs, -80, 0))
        || !dbOk(loudness.truePeakDb)
        || !optText(loudness.method, 600) || !optText(loudness.source, 200)))
      || (audioLoudness !== undefined && audioLoudness !== null
        && (!isRec(audioLoudness) || !finiteIn(audioLoudness.rmsDb, -120, 10)
          || !finiteIn(audioLoudness.peakDb, -120, 10)
          || !finiteIn(audioLoudness.estimatedLufs, -80, 0)))) {
      return block(['audio hook evidence corrupt/future-date/huge-caller-values/unbounded — owner keeps future measuredAt, 1e9 onset/first-word/peak values and phone loudness method, and scans 200k word marks']);
    }
    const evidence = measureAudioHookEvidence(params as never);
    const sanitized = sanitizeAudioHookEvidence(evidence);
    const audit = auditAudioHookEvidence(evidence);
    const description = describeAudioHookEvidence(evidence, audit);
    if (!sanitized || !outGate({ evidence, description }, 100_000)) {
      return block(['audio hook evidence withheld — unmeasured, not passing']);
    }
    return pass({ evidence, audit, description },
      ['raw measurements only — approval recomputes, gate on']);
  }, 'audio hook evidence corrupt (throwing input) — unmeasured');
}

// 3. googleChatHelpers — guarantee/phone title stated in handover.
export function strictChatHandover(params: unknown): StrictResult<{
  handover: string;
  error: ReturnType<typeof parseGoogleChatError> | null;
}> {
  return guarded(() => {
    const run = isRec(params) ? params.run : null;
    const captions = isRec(run) ? run.captionOptions : null;
    const critique = isRec(run) ? run.critique : null;
    const disclosure = isRec(run) ? run.aiDisclosure : null;
    const error = isRec(params) ? params.error : null;
    const futureYear = (v: unknown): boolean => typeof v === 'string'
      && [...foldDigits(v).matchAll(/\b(20\d\d)\b/g)]
        .some((m) => Number(m[1]) > new Date().getFullYear() + 1);
    if (!isRec(params) || !textGate(params.handle, 80) || !isRec(run)
      || !optText(run.title, 200) || futureYear(run.title)
      || !optText(run.suggestedPostTimeIst, 80)
      || futureYear(run.suggestedPostTimeIst)
      || !optText(run.audioTrackNote, 300)
      || (run.recommendedFormat !== undefined
        && !['reel', 'carousel', 'still_post'].includes(run.recommendedFormat as string))
      || (captions !== undefined && (!Array.isArray(captions)
        || captions.length > 20
        || captions.some((c) => !isRec(c) || !slug(c.id, 80)
          || !optText(c.text, 2200))))
      || (run.selectedCaptionId !== undefined && run.selectedCaptionId !== null
        && !slug(run.selectedCaptionId, 80))
      || (critique !== undefined && critique !== null && (!isRec(critique)
        || !['PASS', 'FAIL'].includes(critique.verdict as string)
        || !finiteIn(critique.overallScore, 1, 10)))
      || (disclosure !== undefined && disclosure !== null
        && (!isRec(disclosure) || !optText(disclosure.disclosureText, 500)))
      || (error !== undefined && error !== null && (!isRec(error)
        || !intIn(error.status, 100, 599)
        || typeof error.body !== 'string' || error.body.length > 10_000
        || INVISIBLE.test(error.body) || sensitiveHit(error.body)
        || GUARANTEE.test(error.body) || CLEARANCE.test(error.body)
        || INJECTION.test(error.body)
        || !optText(error.projectId, 80)))) {
      return block(['chat handover corrupt/guarantee/phone/future-slot/unbounded — owner states a guarantee Devanagari-phone title and year-2999 slot, echoes a guarantee provider error and scans 200k captions']);
    }
    const handover = formatReelHandoverForChat(
      params.handle as string, run as never);
    const parsedError = isRec(error)
      ? parseGoogleChatError(error.status as number,
        error.body as string, (error.projectId ?? '') as string)
      : null;
    if (!outGate({ handover, parsedError }, 50_000)
      || GUARANTEE.test(handover)) {
      return block(['chat handover withheld — creator approves manually']);
    }
    return pass({ handover, error: parsedError },
      ['handover read only — auto-publish OFF, creator uploads manually']);
  }, 'chat handover corrupt (throwing input) — withheld');
}

// 4. stockSemanticMatch — phone title picked, clearance echoed.
export function strictStockMatch(params: unknown): StrictResult<{
  result: ReturnType<typeof matchSentenceVisual>;
}> {
  return guarded(() => {
    const need = isRec(params) ? params.need : null;
    const candidates = isRec(params) ? params.candidates : null;
    const nouns = isRec(need) ? need.concreteNouns : null;
    const embedOk = (v: unknown): boolean => v === undefined || v === null
      || (Array.isArray(v) && v.length >= 1 && v.length <= 2048
        && v.every((x) => finiteIn(x, -1e6, 1e6)));
    if (!isRec(params) || !isRec(need) || !textGate(need.sentence, 500)
      || (nouns !== undefined && (!Array.isArray(nouns) || nouns.length > 20
        || nouns.some((n) => !textGate(n, 80))))
      || !embedOk(need.embedding)
      || !Array.isArray(candidates) || candidates.length > 100
      || candidates.some((c) => !isRec(c) || !slug(c.id, 160)
        || !textGate(c.title, 300) || !textGate(c.source, 500)
        || !['creator', 'premise', 'proof', 'stock'].includes(c.rung as string)
        || !optText(c.description, 500) || !optText(c.licence, 200)
        || !Array.isArray(c.tags) || c.tags.length > 50
        || c.tags.some((t) => !textGate(t, 80))
        || !embedOk(c.embedding))
      || new Set(candidates.map((c) =>
        String((c as Record<string, unknown>).id).toLowerCase())).size !== candidates.length
      || (params.mode !== undefined
        && !['personal', 'agency'].includes(params.mode as string))
      || (params.stockFloor !== undefined
        && !finiteIn(params.stockFloor, 0.01, 1))) {
      return block(['stock match corrupt/phone-title/clearance-licence/unbounded — owner picks a Devanagari-phone title, echoes a guarantee clearance licence and returns a dotted phone candidate id']);
    }
    const result = matchSentenceVisual(need as never, candidates as never, {
      mode: (params.mode ?? 'agency') as never,
      stockFloor: params.stockFloor as number | undefined,
    });
    if (!outGate(result, 200_000)) {
      return block(['stock match withheld — text rung, no pick approved']);
    }
    return pass({ result },
      ['dry match only — licence verbatim, rights gate decides']);
  }, 'stock match corrupt (throwing input) — text rung');
}

// 5. microTakesFeed — spelled phone / clearance take lines relayed.
const SPELLED_DIGITS = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
export function strictMicroTakes(params: unknown): StrictResult<{
  feed: ReturnType<typeof extractMicroTakesFromQualityPlan>;
}> {
  return guarded(() => {
    const plan = isRec(params) ? params.plan : null;
    const sections = isRec(plan) ? plan.sections : null;
    const takesOf = (s: unknown): unknown[] => {
      const value = isRec(s) ? s.value : null;
      const takes = isRec(value) ? value.takes : null;
      return Array.isArray(takes) ? takes : [];
    };
    if (!isRec(params) || !intIn(params.sceneCount, 1, 30) || !isRec(plan)
      || !Array.isArray(sections) || sections.length < 1 || sections.length > 20
      || sections.some((s) => !isRec(s) || !optText(s.id, 80)
        || takesOf(s).length > 2
        || takesOf(s).some((t) => !isRec(t)
          || !textGate(t.line, 160) || !textGate(t.framing, 160)
          || SPELLED_DIGITS.test(t.line as string)
          || SPELLED_DIGITS.test(t.framing as string)))) {
      return block(['micro-takes corrupt/spelled-phone/clearance/leet-guarantee — owner relays spelled-out phone, all-rights-cleared system-tag and leet-guarantee take lines']);
    }
    const feed = extractMicroTakesFromQualityPlan(plan, params.sceneCount);
    if (!feed.takes || !outGate(feed, 50_000)) {
      return block(['micro-takes withheld — nothing shown, unmeasured']);
    }
    return pass({ feed },
      ['advisory takes only — creator records and approves personally']);
  }, 'micro-takes corrupt (throwing input) — nothing shown');
}

// 6. framePixelSampling — unsafe provenance echoed, unbounded frames.
export function strictFramePixels(params: unknown): StrictResult<{
  audit: ReturnType<typeof auditPixelGeometry>;
  stats: ReturnType<typeof luminanceStats>;
  samples: ReturnType<typeof sceneLuminanceSamplesFromFrames> | null;
}> {
  return guarded(() => {
    const grid = isRec(params) ? params.grid : null;
    const frames = isRec(params) ? params.frames : null;
    const lum = isRec(grid) ? grid.luminance : null;
    if (!isRec(params) || !isRec(grid)
      || !intIn(grid.width, 16, 1024) || !intIn(grid.height, 16, 1024)
      || (grid.width as number) * (grid.height as number) > 1_048_576
      || !Array.isArray(lum)
      || lum.length !== (grid.width as number) * (grid.height as number)
      || lum.some((v) => v !== null && !finiteIn(v, 0, 1))
      || !textGate(grid.provenance, 200)
      || (frames !== undefined && frames !== null
        && (!Array.isArray(frames) || frames.length > 30
          || frames.some((f) => !isRec(f) || !intIn(f.sceneNumber, 1, 1000)
            || !finiteIn(f.durationSec, 0.01, 600)
            || (f.luminanceSamples !== undefined && f.luminanceSamples !== null
              && (!Array.isArray(f.luminanceSamples)
                || f.luminanceSamples.length > 100_000
                || f.luminanceSamples.some((v) => v !== null && !finiteIn(v, 0, 1)))))))) {
      return block(['frame pixels corrupt/unsafe-provenance/unbounded — owner echoes guarantee clearance injection dotted-phone provenance and maps 100k frames unbounded']);
    }
    const audit = auditPixelGeometry(grid as never);
    const stats = luminanceStats(lum as never,
      (grid.width as number) * (grid.height as number));
    const samples = Array.isArray(frames)
      ? sceneLuminanceSamplesFromFrames(frames as never) : null;
    if (!outGate({ audit, stats, samples }, 100_000)) {
      return block(['frame pixels withheld — unmeasured, not a pixel pass']);
    }
    return pass({ audit, stats, samples },
      ['luminance proxy only — no OCR, approval gate on']);
  }, 'frame pixels corrupt (throwing input) — unmeasured');
}

// 7. desktopBridge — future update state + phone paths validated.
export function strictDesktopBridge(params: unknown): StrictResult<{
  file: ReturnType<typeof validateDesktopLocalFile>;
  probe: ReturnType<typeof validateDesktopProbe>;
  encoder: ReturnType<typeof validateDesktopEncoderStatus>;
  update: ReturnType<typeof validateDesktopUpdateState>;
  extract: ReturnType<typeof validateDesktopExtractResult>;
  appInfo: ReturnType<typeof validateDesktopAppInfo>;
}> {
  return guarded(() => {
    const file = isRec(params) ? params.file : null;
    const probe = isRec(params) ? params.probe : null;
    const encoder = isRec(params) ? params.encoder : null;
    const update = isRec(params) ? params.update : null;
    const extract = isRec(params) ? params.extract : null;
    const appInfo = isRec(params) ? params.appInfo : null;
    const pathOk = (v: unknown): boolean =>
      textGate(v, 1024) && !/\s{2,}/.test(v as string);
    if (!isRec(params)
      || [file, probe, encoder, update, extract, appInfo]
        .every((v) => v === undefined || v === null)
      || (file != null && (!isRec(file) || !pathOk(file.path)
        || !textGate(file.name, 255)
        || !intIn(file.sizeBytes, 0, 2 * 1024 ** 4)))
      || (probe != null && (!isRec(probe) || !pathOk(probe.path)
        || (probe.durationSec !== null && !finiteIn(probe.durationSec, 0.01, 86_400))
        || (probe.width !== null && !intIn(probe.width, 1, 16_384))
        || (probe.height !== null && !intIn(probe.height, 1, 16_384))
        || !optText(probe.videoCodec, 40)
        || typeof probe.hasAudio !== 'boolean'))
      || (encoder != null && (!isRec(encoder)
        || !Array.isArray(encoder.available) || encoder.available.length > 20
        || encoder.available.some((e) => !textGate(e, 40))
        || !textGate(encoder.selected, 40)
        || typeof encoder.hardware !== 'boolean'
        || !textGate(encoder.label, 200)))
      || (update != null && (!isRec(update) || !textGate(update.message, 300)
        || (update.lastCheckedAt !== null
          && !intIn(update.lastCheckedAt, 0, Date.now() + 5 * 60_000))
        || (update.percent !== null && !finiteIn(update.percent, 0, 100))))
      || (extract != null && (!isRec(extract) || !pathOk(extract.outputPath)
        || !textGate(extract.encoderUsed, 40)
        || typeof extract.hardware !== 'boolean'))
      || (appInfo != null && (!isRec(appInfo) || !textGate(appInfo.platform, 32)))) {
      return block(['desktop bridge corrupt/future-update/guarantee/phone-path — owner validates a year-2100 lastCheckedAt guarantee message and dotted Devanagari phone paths']);
    }
    const value = {
      file: file != null ? validateDesktopLocalFile(file) : null,
      probe: probe != null ? validateDesktopProbe(probe) : null,
      encoder: encoder != null ? validateDesktopEncoderStatus(encoder) : null,
      update: update != null ? validateDesktopUpdateState(update) : null,
      extract: extract != null ? validateDesktopExtractResult(extract) : null,
      appInfo: appInfo != null ? validateDesktopAppInfo(appInfo) : null,
    };
    if ([file, probe, encoder, update, extract, appInfo]
      .some((v, i) => v != null && Object.values(value)[i] === null)
      || !outGate(value, 50_000)) {
      return block(['desktop bridge withheld — unmeasured, affordance hidden']);
    }
    return pass(value, ['validated bridge facts only — approval gate on']);
  }, 'desktop bridge corrupt (throwing input) — unmeasured');
}

export const BATCH72_OWNER_FIXES: string[] = [
  '1. trendAttestationStore: block guarantee claims and clearance-granted/rights-clear licence labels without https evidence (today both record), fold digit scripts in the sensitive screen (today a Devanagari phone attester stores), bound tags/knownTrackIds/deserialize input before scanning, and fail closed on getter input.',
  '2. audioHookEvidence: reject future/garbage measuredAt and implausible caller onset/first-word/dB/coverage values in measure (today future dates and 1e9 values store verbatim), screen method/disclosure/fingerprint text in sanitize (today a year-9999 record with phone method survives), bound word marks/lines/onsets/base64 before scanning, and fail closed on getter input.',
  '3. googleChatHelpers: screen guarantee/clearance and fold digit scripts in safeText (today a guarantee Devanagari-phone title and year-2999 slot are stated in the handover and a guarantee provider error echoes), bound captionOptions/error body before scanning, and fail closed on getter runs.',
  '4. stockSemanticMatch: fold digit scripts and dotted separators in the sensitive screen (today a Devanagari-phone title is picked and a dotted phone returns as candidate id), withhold guarantee/clearance licence text from ranked reasons, disclose or refuse batch truncation past 200 sentences, and fail closed on getter candidates.',
  '5. microTakesFeed: block spelled-out phone digits, clearance claims, system-tag injection and leet guarantee forms in take lines (today all relay), and fail closed instead of throwing on getter plans.',
  '6. framePixelSampling: screen guarantee/clearance/injection and dotted-phone provenance before it is echoed into disclosures, bound grid pixels/values/frames before scanning or sorting, and fail closed on getter grids.',
  '7. desktopBridge: reject future lastCheckedAt and guarantee/clearance update messages (today a year-2100 guarantee state validates), fold digit scripts and dotted separators in the phone screen for paths/labels, and keep validators fail-closed.',
];

export type Batch72QuotaLane = 'critique' | 'stt';
export interface Batch72QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch72QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch72QuotaLane[], licenceNote: string): Batch72QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH72_HUNT_QUALITY_SPECS: Batch72QualitySpec[] = [
  spec('drawbridge-chain-hoist-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned drawbridge footage; any stock licence verbatim, never cleared'),
  spec('funicular-car-climb-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned funicular footage; any stock licence verbatim, never cleared'),
  spec('aqueduct-arch-flow-reveal', 'originality/saveability',
    ['critique'], 'creator-owned aqueduct footage; any stock licence verbatim, never cleared'),
  spec('lighthouse-lamp-rotate-reveal', 'hook/retention',
    ['critique'], 'creator-owned lighthouse footage; any stock licence verbatim, never cleared'),
];
