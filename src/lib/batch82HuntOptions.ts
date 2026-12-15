// Batch 82 hunt — fresh server trust modules not hunted in
// batches 39-81 (checked every batch*HuntOptions header/import:
// transitionPresets, videoSourcing, sttEars and stockRelevance
// appear in none of them; voiceChain hunted batch42 and
// quotaBudget hunted/fixed repeatedly — both skipped).
// Probes in-memory / temp-dir only, fake numbers; no network,
// provider, real cache/store or real media (renderPresetGraph
// probe reached ffmpeg only with a 50ms timeout in /tmp and
// failed; no file written). Guards only: owners NOT edited;
// BATCH82_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch82Hunt.test.ts):
// transitionPresets renderPresetGraph accepts an arbitrary
// filterComplex/lavfi ('movie=/etc/passwd' reached ffmpeg),
// 1000 https:// inputs and a '-y.mp4' overwrite outputPath,
// unbounded; accent kind 'toString' passes the `in` check and
// crashes, 20000 accents yield 18560 warnings / 163k graph,
// guardFlashDensity echoes guarantee-phone corrupt times and
// 20000 violations, label errors echo 5k guarantee-phone text
// and a 100k label is spliced whole, flashPop at 3600s builds.
// videoSourcing buildYtDlpDownloadArgs passes a leading-dash
// '--exec=...' url and '-o...' template through as yt-dlp
// options and NaN/Infinity max-filesize; search maxResults
// '5&key=evil' injects a second key param and throw text
// echoes guarantee/Bengali-phone; rank minOverlap -5 passes a
// zero-overlap candidate, 20000 candidates rank unbounded,
// premise queries carry guarantee-phone + 5k words verbatim,
// trim/probe hand https:// and '--help' paths to ffmpeg/
// ffprobe with -ss Infinity / -t NaN and echo throw text.
// sttEars maxAttempts 50 + 50 models makes 50 provider calls
// (quota), classify/attempted echo guarantee-phone, a screened
// or >100k JSON response falls through to plain-text parsing
// and echoes the raw JSON as a transcript line, clean JSON
// lines keep endSec 1e12 (500 lines unbounded), NaN duration
// yields NaN line times, word marks validate 4000 unbounded,
// prepareSttWavInput throws RangeError on a truncated fmt
// chunk and takes unbounded base64.
// stockRelevance decideStockShipOrFallback ships a forged
// ranked entry (fabricated passes/floor, score 999) under a
// bogus visionState and echoes a 5k guarantee-phone title in
// the note, buildSceneStockQueries emits guarantee-phone 5k
// provider queries verbatim, rank scores 20000 candidates
// unbounded, and non-string tags / getter titles throw echo.
import {
  accentFrames, flashPop, guardFlashDensity,
} from '../../server/transitionPresets';
import {
  buildPremiseSearchQueries, buildYtDlpDownloadArgs,
  isYouTubeUrl, rankYouTubeCandidates,
} from '../../server/videoSourcing';
import {
  parseSttEarsResponse, prepareSttWavInput,
} from '../../server/sttEars';
import {
  buildSceneStockQueries, decideStockShipOrFallback,
  partitionCandidatesByLicence, rankStockCandidates,
} from '../../server/stockRelevance';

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
export function sensitiveHit82(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit82(v)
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


// 1. transitionPresets — arbitrary filtergraph/lavfi render,
// accent kind prototype crash, unbounded accents/violations.
export async function strictTransitionAccent(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !slug(params.inputLabel, 32)
      || !numIn(params.reelDurationSec, 0.5, 600)
      || !Number.isInteger(params.accentCount)
      || !numIn(params.accentCount, 0, 24)
      || !numIn(params.accentAtSec, 0, 600)
      || (params.accentAtSec as number) > (params.reelDurationSec as number)
      || !['invert_flash', 'glow_pulse', 'lens_distort', 'xray'].includes(params.accentKind as string)
      || !Number.isInteger(params.flashCount)
      || !numIn(params.flashCount, 0, 24)
      || !numIn(params.flashIntervalSec, 0.34, 60)) {
      return block(['transition preset corrupt/injection/echo/unbounded — owner renderPresetGraph accepts arbitrary movie=/etc/passwd filterComplex/lavfi, 1000 URL inputs and overwrite output paths, accent kind toString crashes past the in-check, and 20000 accents/flash times yield unbounded warnings/violations']);
    }
    const accents = Array.from(
      { length: params.accentCount as number }, (_, i) => ({
        atSec: Math.min(
          (params.accentAtSec as number) + i * 2.5,
          params.reelDurationSec as number),
        kind: params.accentKind as 'invert_flash' | 'glow_pulse' | 'lens_distort' | 'xray',
      }));
    const built = accentFrames({
      inputLabel: params.inputLabel as string,
      reelDurationSec: params.reelDurationSec as number,
      accents,
    });
    const pop = flashPop({
      inputLabel: params.inputLabel as string,
      atSec: params.accentAtSec as number,
    });
    const density = guardFlashDensity(Array.from(
      { length: params.flashCount as number },
      (_, i) => i * (params.flashIntervalSec as number)));
    if (!density.ok || built.filterComplex.length > 10_000) {
      return block(['transition preset withheld — flash density or graph bound failed']);
    }
    const value = {
      appliedAccents: built.appliedAccents,
      warnings: built.warnings.length,
      graphChars: built.filterComplex.length,
      popChars: pop.filterComplex.length,
      flashOk: density.ok, maxInAnySecond: density.maxInAnySecond,
    };
    if (!outGate(value, 10_000)) return block(['transition preset withheld']);
    return pass(value, ['dry builders only — renderPresetGraph never called, no ffmpeg run']);
  }, 'transition preset corrupt (throwing input) — withheld');
}

// 2. videoSourcing — yt-dlp option injection, search-param
// injection, negative-overlap pass, unbounded rank/queries.
export async function strictVideoSourcingPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !textGate(params.query, 120)
      || !textGate(params.premiseText, 240)
      || !textGate(params.title, 160)
      || !textGate(params.channelTitle, 80)
      || !slug(params.videoId, 32)
      || !Number.isInteger(params.maxResults)
      || !numIn(params.maxResults, 1, 10)
      || !Number.isInteger(params.minOverlap)
      || !numIn(params.minOverlap, 1, 4)
      || !numIn(params.maxBytes, 1_000_000, 25 * 1024 * 1024)) {
      return block(['video sourcing corrupt/injection/echo/unbounded — owner passes a leading-dash --exec url and NaN/Infinity max-filesize to yt-dlp, maxResults injects a second key search param, minOverlap -5 passes zero-overlap candidates, and premise queries/rank carry guarantee-phone text unbounded']);
    }
    const url = `https://www.youtube.com/watch?v=${params.videoId as string}`;
    if (!isYouTubeUrl(url)) return block(['video sourcing withheld — url not youtube']);
    const args = buildYtDlpDownloadArgs({
      url, outputTemplate: '/tmp/proofcut-clip.%(ext)s',
      maxBytes: params.maxBytes as number,
    });
    const queries = buildPremiseSearchQueries({
      query: params.query as string,
      premiseText: params.premiseText as string, maxQueries: 5,
    });
    const ranked = rankYouTubeCandidates([{
      videoId: params.videoId as string,
      title: params.title as string,
      channelTitle: params.channelTitle as string, url,
    }], params.premiseText as string, params.minOverlap as number);
    const value = {
      argCount: args.length, lastArgIsUrl: args[args.length - 1] === url,
      maxFilesize: args[args.indexOf('--max-filesize') + 1],
      queries, ranked: ranked.length,
      overlap: ranked[0]?.overlap ?? 0,
    };
    if (!outGate(value, 20_000)) return block(['video sourcing withheld']);
    return pass(value, ['dry arg/query/rank plan only — no download, search or provider call']);
  }, 'video sourcing corrupt (throwing input) — withheld');
}

// 3. sttEars — unbounded attempts/models quota, screened-JSON
// echo fallthrough, 1e12/NaN line times, wav truncation throw.
export async function strictSttEarsParse(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !textGate(params.transcriptLine, 220)
      || !textGate(params.deliveryNotes, 200)
      || typeof params.model !== 'string'
      || !/^[a-z0-9][a-z0-9.-]{2,60}$/.test(params.model)
      || GUARANTEE.test(params.model)
      || !numIn(params.totalDurationSec, 0.5, 3600)
      || !Number.isInteger(params.lineCount)
      || !numIn(params.lineCount, 1, 50)
      || !numIn(params.lineEndSec, 0.1, 3600)
      || (params.lineEndSec as number) > (params.totalDurationSec as number)
      || !Number.isInteger(params.maxAttempts)
      || !numIn(params.maxAttempts, 1, 2)
      || typeof params.wavBase64 !== 'string'
      || params.wavBase64.length > 100_000
      || !/^[A-Za-z0-9+/=]*$/.test(params.wavBase64)) {
      return block(['stt ears corrupt/echo/quota/unbounded — owner makes 50 provider calls under maxAttempts 50 with 50 models, screened JSON echoes raw as a transcript line, endSec 1e12 and NaN durations survive parsing, and a truncated WAV fmt chunk throws']);
    }
    const rawText = JSON.stringify({
      lines: Array.from({ length: params.lineCount as number }, () => ({
        startSec: 0, endSec: params.lineEndSec,
        text: params.transcriptLine,
      })),
      deliveryNotes: params.deliveryNotes,
    });
    const parsed = parseSttEarsResponse({
      rawText, model: params.model,
      totalDurationSec: params.totalDurationSec as number,
    });
    const prep = prepareSttWavInput(params.wavBase64);
    if (parsed.lines.length !== params.lineCount
      || parsed.lines.some((l) => !Number.isFinite(l.startSec)
        || !Number.isFinite(l.endSec)
        || l.endSec > (params.totalDurationSec as number))) {
      return block(['stt ears withheld — parsed lines corrupt or out of range']);
    }
    const value = {
      lines: parsed.lines.length,
      firstText: parsed.lines[0]?.text,
      deliveryNotes: parsed.deliveryNotes,
      downsampled: prep.downsampled,
      maxAttempts: params.maxAttempts,
    };
    if (!outGate(value, 20_000)) return block(['stt ears withheld']);
    return pass(value, ['parse/prep only — no provider call, quota untouched']);
  }, 'stt ears corrupt (throwing input) — unmeasured');
}

// 4. stockRelevance — forged ranked ship under bogus vision
// state, title/query echo, unbounded rank, getter throws.
export async function strictStockRelevance(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !textGate(params.title, 160)
      || !textGate(params.tag, 60)
      || !textGate(params.noun, 60)
      || !textGate(params.licence, 120)
      || !['personal', 'agency'].includes(params.mode as string)
      || !['scored', 'unavailable', 'disabled', 'not_run'].includes(params.visionState as string)
      || !Number.isInteger(params.candidateCount)
      || !numIn(params.candidateCount, 1, 24)) {
      return block(['stock relevance corrupt/echo/unbounded — owner ships a forged ranked entry under a bogus visionState, echoes a 5k guarantee-phone title in the ship note, emits guarantee-phone provider queries verbatim, and ranks 20000 candidates unbounded']);
    }
    const candidates = Array.from(
      { length: params.candidateCount as number }, () => ({
        title: params.title as string,
        tags: [params.tag as string],
        licence: params.licence as string,
      }));
    const need = { concreteNouns: [params.noun as string] };
    const ranked = rankStockCandidates(candidates, need);
    const part = partitionCandidatesByLicence(candidates, params.mode as 'personal' | 'agency');
    const decision = decideStockShipOrFallback({
      ranked: part.usable.length ? ranked : [],
      visionState: params.visionState as 'scored' | 'unavailable' | 'disabled' | 'not_run',
    });
    const queries = buildSceneStockQueries(need);
    const value = {
      ranked: ranked.length,
      bestScore: ranked[0]?.relevance.score ?? 0,
      usable: part.usable.length, rejected: part.rejected.length,
      ship: decision.ship.length, fallback: decision.fallback,
      queries,
    };
    if (!outGate(value, 20_000)) return block(['stock relevance withheld']);
    return pass(value, ['tag relevance only — picture not seen, licence carried verbatim, never cleared']);
  }, 'stock relevance corrupt (throwing input) — unmeasured');
}

export const BATCH82_OWNER_FIXES: string[] = [
  '1. transitionPresets: renderPresetGraph must only render builder-produced graphs (today arbitrary filterComplex/lavfi movie=/etc/passwd reaches ffmpeg, 1000 https:// inputs and a -y.mp4 overwrite outputPath are accepted, inputs/graph/timeout unbounded); own-property enum accent kinds (toString/constructor pass the in-check and crash today); bound accent/flash counts and warnings/violations (20000 accents yield 18560 warnings/163k graph, 20000 flash violations); never echo corrupt label/number text (5k guarantee-phone label error today) and bound label length (100k label spliced whole); refuse accents/flashPop beyond reel duration.',
  '2. videoSourcing: validate download url/template before yt-dlp (a leading-dash --exec=... url and -o template ride as options today, NaN/Infinity maxBytes become NaNM/InfinityM); integer-bound maxResults and build the search URL with URLSearchParams (maxResults 5&key=evil injects a second key param today) and redact throw/error detail (guarantee-Bengali-phone echo today); clamp minOverlap to >=1 (zero-overlap candidate passes at -5 today) and bound candidates/title/query/noun text (20000 ranked, guarantee-phone 5k premise queries verbatim today); refuse dash/URL paths and NaN/Infinity durations in trim/probe/sample (https input, --help ffprobe path, -ss Infinity/-t NaN today) and redact trim throw notes.',
  '3. sttEars: cap maxAttempts/models at the lane contract (50 attempts + 50 models make 50 provider calls today — quota); screened/oversized JSON must fail closed, never fall through to plain-text echo of the raw JSON as a transcript line; bound line/word-mark counts and clamp/reject line times outside the audio (endSec 1e12 kept, 500 lines, NaN duration yields NaN times, 4000 word marks today); slug-validate model and redact classify/attempted/reservation disclosure text (guarantee-phone echo today); bound wavBase64 and fail closed on truncated WAV chunks (RangeError today).',
  '4. stockRelevance: decideStockShipOrFallback must re-derive or validate ranked relevance and enum visionState (a forged passes/floor entry with score 999 ships under visionState bogus today); never echo candidate title/licence/noun text unbounded (5k guarantee-phone title in the ship note and provider queries today); bound candidate/tag/title/noun counts and lengths (20000 ranked today); fail closed on non-string tags/nouns and getter inputs instead of throwing echo.',
];

export type Batch82QuotaLane = 'critique' | 'stt';
export interface Batch82QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch82QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch82QuotaLane[], licenceNote: string): Batch82QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH82_HUNT_QUALITY_SPECS: Batch82QualitySpec[] = [
  spec('seagrass-meadow-sway-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned seagrass footage; any stock licence verbatim, never cleared'),
  spec('waterfall-mist-rise-reveal', 'retention/originality',
    ['stt', 'critique'], 'creator-owned waterfall footage; any stock licence verbatim, never cleared'),
  spec('moss-cushion-glow-reveal', 'hook/saveability',
    ['critique'], 'creator-owned moss footage; any stock licence verbatim, never cleared'),
  spec('anemone-tentacle-wave-reveal', 'creator material/retention',
    ['critique'], 'creator-owned anemone footage; any stock licence verbatim, never cleared'),
];
