// Batch 81 hunt — fresh server trust modules not hunted in
// batches 39-80 (checked every batch*HuntOptions header/import:
// seamRenderApply, stockVision, ffprobeVerify and
// voiceTakeImport appear in none of them — untouched here).
// Probes in-memory / temp-dir only, fake numbers; no network,
// provider, real cache/store or real media. Guards only: owners
// NOT edited; BATCH81_OWNER_FIXES ranks source fixes worst-first.
// Dry, fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch81Hunt.test.ts):
// seamRenderApply's dry verifier only bans ;[] and whitespace in
// a filter fragment, so a comma chain
// '{prev}{cur}xfade=...,movie=/etc/passwd{out}' verifies ok:true
// (filtergraph injection past the proof gate); NaN/negative scene
// durations also verify ok:true; a guarantee+Bengali-phone cover
// asset id of 200k chars echoes into instruction+reason and
// applies; 5000 scenes yield 5000 dry blocks / 654k JSON; the
// approval fingerprint ignores voiceover-line content swaps.
// stockVision trusts its disk cache verbatim: a forged entry
// dated 2999 with relevance 999, focal 99/-5 and a guarantee/
// phone/Bearer reason is served from cache (combinedScore 7993),
// negative usage (-1000000) and a NaN daily cap bypass the daily
// quota, env cap 999999999 is accepted, a forged 2999 clock
// stamps cache+usage in 2999, model-throw and quota-reservation
// text echo guarantee/phone/Bearer into the note, prompt fields
// carry ignore-previous/guarantee/phone text verbatim, 10000
// candidates build a 729k prompt, and verifyPremiseFrames sends
// 10000 unbounded images (10.5MB) and propagates throw echo.
// ffprobeVerify verifies an invalid declaredKind
// ('guaranteed-<Bengali phone>') and a motion video declared as
// image, stamps nowISO 2999 / guarantee-phone verbatim, echoes
// unknown container/codec guarantee-phone text while still
// verifying, hands a https:// stagedPath to the runner (URL
// fetch by ffprobe), echoes runner-throw/stderr guarantee/
// Bearer text, parseFfprobeJson with a NaN/Infinity cap accepts
// 2MB, sanitizeProbeSummary mints hasMotionVideo from a
// guarantee-phone codec with 2999 measuredAt, 5000-char
// container, sizeBytes 1e18 and unchecked stream fields, and
// getter inputs throw. voiceTakeImport parses/derives 20000
// silence spans unbounded, aligns 2000 segments unbounded,
// accepts a 1e12s segment, echoes guarantee-phone file paths in
// not-found reasons and guarantee-phone getter errors in detail,
// and echoes corrupt totalDurationSec text in throws.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  planSeamRenderApply, seamRenderFingerprint,
  verifySeamRenderInstructions,
} from '../../server/seamRenderApply';
import { scoreStockCandidatesWithVision } from '../../server/stockVision';
import {
  FFPROBE_MAX_OUTPUT_BYTES, parseFfprobeJson, sanitizeProbeSummary,
  verifyProbeJson,
} from '../../server/ffprobeVerify';
import {
  alignSegmentsToScenes, deriveSpeechSegments,
  parseSilenceDetectOutput,
} from '../../server/voiceTakeImport';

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
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/u;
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
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
export function sensitiveHit81(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text);
}
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit81(v)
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
const slug = (v: unknown, max = 64): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
  && v.replace(/\D/g, '').length < 9;
const clockOk = (v: unknown): v is number =>
  numIn(v, Date.now() - 5 * 60_000, Date.now() + 5 * 60_000);

// 1. seamRenderApply — comma-chain filtergraph injection past
// the dry verifier, NaN/negative durations verify, cover-id
// echo/unbounded, 5000-scene blocks, fingerprint line-swap.
export async function strictSeamRenderApply(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !Number.isInteger(params.sceneCount)
      || !numIn(params.sceneCount, 2, 50)
      || !numIn(params.durationSec, 0.1, 600)
      || !slug(params.visualSourceType, 60)
      || GUARANTEE.test(params.visualSourceType as string)
      || !(params.soundCue === '' || textGate(params.soundCue, 200))
      || !textGate(params.voiceoverLine, 300)
      || !slug(params.coverAssetId, 64)
      || GUARANTEE.test(params.coverAssetId as string)
      || typeof params.hasVoiceTrack !== 'boolean'
      || typeof params.approved !== 'boolean') {
      return block(['seam render corrupt/injection/echo/unbounded — owner dry verifier accepts a comma-chained movie=/etc/passwd filter fragment and NaN/negative scene durations, echoes guarantee-phone cover ids unbounded, and 5000 scenes yield 5000 dry blocks']);
    }
    const scenes = Array.from(
      { length: params.sceneCount as number }, () => ({
        durationSec: params.durationSec as number,
        visualSourceType: params.visualSourceType as string,
        soundCue: params.soundCue as string,
        voiceoverLine: params.voiceoverLine as string,
      }));
    const result = planSeamRenderApply({
      scenes,
      hasVoiceTrack: params.hasVoiceTrack,
      approved: params.approved,
      expectedFingerprint: params.approved
        ? seamRenderFingerprint(scenes) : undefined,
      coverAssetIds: { 1: params.coverAssetId as string },
    });
    const dry = verifySeamRenderInstructions(scenes, result.plannedInstructions);
    if (!dry.ok || dry.blocks.length > 50) {
      return block(['seam render withheld — dry verification failed']);
    }
    const value = {
      status: result.status, applied: result.applied,
      fingerprint: result.fingerprint,
      planned: result.plannedInstructions.length,
      toApply: result.instructionsToApply.length,
      kinds: result.plannedInstructions.map((i) => i.kind),
    };
    if (!outGate(value, 10_000)) return block(['seam render withheld']);
    return pass(value, ['dry plan only — no render spliced, approval gate on']);
  }, 'seam render corrupt (throwing input) — withheld');
}

// 2. stockVision — forged 2999 cache served verbatim, negative
// usage / NaN cap quota bypass, throw/reservation echo, prompt
// injection, unbounded candidates/images.
export async function strictStockVisionScore(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(async () => {
    if (!isRec(params) || !slug(params.candidateId, 64)
      || GUARANTEE.test(params.candidateId as string)
      || !textGate(params.title, 160)
      || !textGate(params.needNoun, 80)
      || !textGate(params.visualDescription, 240)
      || !textGate(params.reason, 160)
      || !numIn(params.relevance, 0, 1)
      || !Number.isInteger(params.candidateCount)
      || !numIn(params.candidateCount, 1, 6)
      || !Number.isInteger(params.dailyCap)
      || !numIn(params.dailyCap, 1, 20)
      || !Number.isInteger(params.usageToday)
      || !numIn(params.usageToday, 0, 20)
      || !clockOk(params.nowMs)) {
      return block(['stock vision corrupt/echo/forged-clock/unbounded — owner serves a forged 2999 cache entry (relevance 999, guarantee-phone-Bearer reason) verbatim, negative usage and NaN cap bypass the daily quota, and prompt fields carry injection/guarantee/phone text']);
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'batch81-vision-'));
    try {
      const cacheFile = path.join(dir, 'cache.json');
      const today = new Date(params.nowMs as number).toISOString().slice(0, 10);
      fs.writeFileSync(cacheFile, JSON.stringify({
        entries: {}, usage: { [today]: params.usageToday },
      }));
      const candidates = Array.from(
        { length: params.candidateCount as number }, (_, i) => ({
          id: `${params.candidateId as string}-${i}`,
          title: params.title as string,
          mediaUrl: `https://example.invalid/media-${i}.jpg`,
          sourcePageUrl: `https://example.invalid/page-${i}`,
          mediaType: 'image' as const,
          thumbnailUrl: `https://example.invalid/thumb-${i}.jpg`,
        }));
      const result = await scoreStockCandidatesWithVision({
        candidates,
        need: {
          concreteNouns: [params.needNoun as string],
          visualDescription: params.visualDescription as string,
        },
        cacheFile,
        dailyCap: params.dailyCap as number,
        now: params.nowMs as number,
        fetchThumbnail: async () => ({ mimeType: 'image/jpeg', dataBase64: 'AA' }),
        callModel: async () => JSON.stringify({
          scores: candidates.map((_, index) => ({
            index, relevance: params.relevance, reason: params.reason,
          })),
        }),
      });
      const value = {
        status: result.status, note: result.note,
        callsUsed: result.callsUsed, cacheHits: result.cacheHits,
        scores: [...result.scores.values()],
      };
      if (!outGate(value, 20_000)) return block(['stock vision withheld']);
      return pass(value, ['injected fake model/thumbnail, temp cache only — no provider call spent']);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 'stock vision corrupt (throwing input) — withheld');
}

// 3. ffprobeVerify — invalid kind / motion-as-image verified,
// 2999/guarantee measuredAt, container/codec echo, URL staged
// path, NaN output cap, sanitize mints motion, getter throws.
export async function strictFfprobeVerify(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !['video', 'image', 'audio'].includes(params.declaredKind as string)
      || !slug(params.container, 32)
      || GUARANTEE.test(params.container as string)
      || !slug(params.codecName, 32)
      || GUARANTEE.test(params.codecName as string)
      || !textGate(params.filename, 120)
      || !/^[A-Za-z0-9][A-Za-z0-9_-]*\.(mp4|mov|mkv|webm|mp3|wav|png|jpg)$/.test(params.filename as string)
      || !Number.isInteger(params.width) || !numIn(params.width, 16, 7680)
      || !Number.isInteger(params.height) || !numIn(params.height, 16, 7680)
      || !numIn(params.durationSec, 0.1, 14_400)
      || !numIn(params.fps, 1, 240)
      || !numIn(params.sizeBytes, 1, 10 ** 12)
      || !clockOk(params.nowMs)) {
      return block(['ffprobe verify corrupt/echo/forged-clock — owner verifies an invalid declared kind and motion video declared as image, stamps 2999/guarantee-phone measuredAt, echoes unknown container/codec text, accepts a URL staged path and a NaN output cap, and sanitize mints motion from a guarantee-phone codec']);
    }
    const probe = {
      format: {
        format_name: params.container, duration: String(params.durationSec),
        size: String(params.sizeBytes),
      },
      streams: [
        {
          index: 0, codec_type: 'video', codec_name: params.codecName,
          width: params.width, height: params.height,
          duration: String(params.durationSec),
          avg_frame_rate: `${params.fps}/1`, nb_frames: '300',
        },
        {
          index: 1, codec_type: 'audio', codec_name: 'aac', channels: 2,
          sample_rate: '48000', duration: String(params.durationSec),
        },
      ],
    };
    parseFfprobeJson(JSON.stringify(probe), FFPROBE_MAX_OUTPUT_BYTES);
    const result = verifyProbeJson(probe, {
      declaredKind: params.declaredKind as 'video' | 'image' | 'audio',
      filename: params.filename as string,
      expectAudio: true,
      nowISO: new Date(params.nowMs as number).toISOString(),
    });
    if (result.verdict !== 'verified' || !result.summary
      || !sanitizeProbeSummary(result.summary)) {
      return block(['ffprobe verify withheld — probe did not verify cleanly']);
    }
    const value = {
      verdict: result.verdict, container: result.summary.container,
      durationSec: result.summary.durationSec,
      streams: result.summary.streams.length,
      hasMotionVideo: result.summary.hasMotionVideo,
      hasAudio: result.summary.hasAudio,
      measuredAt: result.summary.measuredAt,
    };
    if (!outGate(value, 10_000)) return block(['ffprobe verify withheld']);
    return pass(value, ['parsed probe object only — no ffprobe run, licence not proven']);
  }, 'ffprobe verify corrupt (throwing input) — unmeasured');
}

// 4. voiceTakeImport — unbounded silence/segment parsing and
// alignment, 1e12s segment, path/getter/corrupt-text echo.
export async function strictVoiceTakeAlign(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !Number.isInteger(params.sceneCount)
      || !numIn(params.sceneCount, 1, 50)
      || !numIn(params.sceneDurationSec, 0.1, 600)
      || !Number.isInteger(params.segmentCount)
      || !numIn(params.segmentCount, 0, 100)
      || !numIn(params.segmentDurationSec, 0.1, 600)
      || !numIn(params.totalDurationSec, 0.5, 3600)
      || !Number.isInteger(params.silenceCount)
      || !numIn(params.silenceCount, 0, 100)
      || !textGate(params.voiceoverLine, 300)
      || !slug(params.fileLabel, 64)
      || GUARANTEE.test(params.fileLabel as string)) {
      return block(['voice take corrupt/echo/unbounded — owner parses and derives 20000 silence spans and aligns 2000 segments unbounded, accepts a 1e12s segment, and echoes guarantee-phone file paths and getter errors']);
    }
    const total = params.totalDurationSec as number;
    const stderr = Array.from(
      { length: params.silenceCount as number }, (_, i) => {
        const start = (total / ((params.silenceCount as number) + 1)) * (i + 1);
        return `silence_start: ${start.toFixed(3)}\n`
          + `silence_end: ${(start + 0.05).toFixed(3)}`;
      }).join('\n');
    const silences = parseSilenceDetectOutput(stderr, total);
    const derived = deriveSpeechSegments(silences, total);
    const segDur = params.segmentDurationSec as number;
    const segments = Array.from(
      { length: params.segmentCount as number }, (_, i) => ({
        index: i, startSec: i * (segDur + 0.5),
        endSec: i * (segDur + 0.5) + segDur, durationSec: segDur,
      }));
    const scenes = Array.from(
      { length: params.sceneCount as number }, (_, i) => ({
        sceneNumber: i + 1,
        durationSec: params.sceneDurationSec as number,
        voiceoverLine: params.voiceoverLine as string,
      }));
    const assignment = alignSegmentsToScenes(segments, scenes);
    const value = {
      fileLabel: params.fileLabel,
      silences: silences.length, derivedSegments: derived.segments.length,
      dropped: derived.dropped,
      placedScenes: assignment.sceneSegments.filter((s) => s.length > 0).length,
      unplaced: assignment.unplacedSegmentIndexes.length,
    };
    if (!outGate(value, 10_000)) return block(['voice take withheld']);
    return pass(value, ['pure timing helpers only — no ffmpeg, no take imported']);
  }, 'voice take corrupt (throwing input) — unmeasured');
}

export const BATCH81_OWNER_FIXES: string[] = [
  '1. seamRenderApply: dry-verify the exact generated fragment shape per kind (today only ;[]/whitespace are banned, so a comma-chained movie=/etc/passwd or drawtext fragment verifies ok:true — filtergraph injection past the proof gate); reject NaN/negative/oversize scene durations in the verifier (ok:true today); slug/bound coverAssetId (guarantee-phone 200k id echoes and applies today); cap scene count before planning (5000 scenes yield 5000 blocks/654k JSON); bind voiceover-line content into the approval fingerprint (line swaps keep the fingerprint today); fail closed on getter inputs.',
  '2. stockVision: validate cache entries on load (a forged 2999-dated entry with relevance 999, focal 99/-5 and guarantee-phone-Bearer reason is served verbatim today, combinedScore 7993); reject future-dated entries/clocks and stamp usage only for real days; integer/bound usage and daily cap (negative usage and NaN cap bypass quota today, env cap 999999999 accepted); redact model-throw and quota-reservation text in notes; screen prompt fields for injection/guarantee/phone and bound candidate/image counts and sizes (10000 candidates build a 729k prompt, verifyPremiseFrames sends 10000 images and propagates throw echo).',
  '3. ffprobeVerify: enum-validate declaredKind (an invalid guarantee-phone kind verifies today) and reject motion video declared as image; bound nowISO to a sane clock (2999 and guarantee-phone stamps verbatim today); never echo unknown container/codec text and do not verify unknown containers; refuse URL/option staged paths before the runner (https:// handed to ffprobe today); finite/bound the output cap (NaN/Infinity accept 2MB today); sanitizeProbeSummary must allowlist codecs/containers and bound measuredAt/container/size/stream fields (it mints hasMotionVideo from a guarantee-phone codec today); redact runner-throw/stderr detail; fail closed on getters.',
  '4. voiceTakeImport: bound silencedetect output length and span/segment/scene counts (20000 spans parsed/derived and 2000 segments aligned unbounded today); bound segment end/duration against the take (a 1e12s segment is accepted today); never echo file paths, extensions, corrupt timing values or getter error text in reasons/detail/throws (guarantee-phone path and detail echo today).',
];

export type Batch81QuotaLane = 'critique' | 'stt';
export interface Batch81QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch81QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch81QuotaLane[], licenceNote: string): Batch81QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH81_HUNT_QUALITY_SPECS: Batch81QualitySpec[] = [
  spec('mangrove-propagule-drop-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned mangrove footage; any stock licence verbatim, never cleared'),
  spec('glacier-calving-front-reveal', 'retention/originality',
    ['stt', 'critique'], 'creator-owned glacier footage; any stock licence verbatim, never cleared'),
  spec('lichen-crust-spread-reveal', 'hook/saveability',
    ['critique'], 'creator-owned lichen footage; any stock licence verbatim, never cleared'),
  spec('coral-polyp-open-reveal', 'creator material/retention',
    ['critique'], 'creator-owned coral footage; any stock licence verbatim, never cleared'),
];
