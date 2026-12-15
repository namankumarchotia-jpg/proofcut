// Batch 83 hunt — fresh modules not hunted in batches 39-82
// (checked every batch*HuntOptions header/import: bgmSourcing,
// multiLlm, bgmArranger and memeCard appear in none of them;
// transitionPresets/videoSourcing/sttEars/stockRelevance were
// batch82, agencyApprovalToken batch75 — all skipped).
// Probes in-memory / temp-dir only, fake numbers/keys, fake
// fetch/factory/ffmpeg scripts; no network, provider, real
// cache/store or real media. Guards only: owners NOT edited;
// BATCH83_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch83Hunt.test.ts):
// bgmSourcing downloadBgmCandidate joins an unchecked
// creatorId ('../../escape83') into the cache path and writes
// outside dataRoot, and mints commercialAllowed from a forged
// CC0 label paired with a by-nc-nd code (no mode recheck);
// parse keeps 2000 results with 5k ids, 50k guarantee-Bengali-
// phone attribution, durationSec 1e12, javascript: source page,
// ?key= creator URL and 500 genres; assessTempoDetectability
// calls NaN bpm/confidence detectable and 999 confidence
// '99900%'; rank scores 20000 candidates, getter ids throw
// echo, search page_size=NaN with guarantee-phone query text,
// source failures echo guarantee-phone titles under a forged
// 2999 clock + Infinity budget, pickReusable picks a forged
// CC0 guarantee-phone asset dated 2999.
// multiLlm one call fires 16 provider calls (8 seats x retry)
// with no quota reservation on any non-Gemini seat, sending a
// 50k guarantee-phone prompt to every seat incl. paid ones;
// a caller reserveAttempt returning allowed:true bypasses
// Gemini quota entirely; forged usage tokens (-5, 1e12, NaN,
// Infinity) and a 5M-char Gemini text return verbatim;
// cloudflareChatUrl accepts a phone-number account id.
// bgmArranger buildBgmFilterGraph launders 'all rights
// cleared guaranteed call <phone>' and a 100k guarantee-
// Bengali-phone licenceNote into commercialAllowed:true,
// carried verbatim; measureAudioSegmentDb splices an
// arbitrary preFilter ('movie=/etc/passwd,...') into ffmpeg
// with an https:// input and -ss 1e12; 20000 envelope points
// build a 753k expression; intro/duration errors echo 5k
// guarantee-phone text and licenceNote getters throw echo.
// memeCard isValidMemeTemplate accepts a guarantee-phone
// name, phone id and 50k ?key=secret URL; rank cache returns
// shared selection objects a caller can poison for the next
// caller; non-string point text and template getters throw
// echo; sourceMemeCardsForPoints runs 200 points into 402
// notes / 443k chars echoing guarantee-phone download errors
// under a forged 2999 clock; cropMemeCardBlankPanel hands
// '--help' and https:// paths to ffprobe unrefused.
import {
  assessTempoDetectability, parseOpenverseAudioResults,
  rankBgmCandidates,
} from '../../server/bgmSourcing';
import {
  cloudflareChatUrl, geminiModelOrder,
} from '../../server/multiLlm';
import {
  buildBgmFilterGraph, buildGainEnvelopeExpr,
  buildSidechainDuckFragment,
} from '../../server/bgmArranger';
import {
  detectMemeIntents, rankMemeTemplatesForPoint,
  sanitizeMemeTemplates,
} from '../../server/memeCard';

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
export function sensitiveHit83(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text);
}
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed|gu[a4]r[a4]ntee/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit83(v)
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


// 1. bgmSourcing — creatorId path traversal write, forged
// CC0 commercial mint, unbounded parse, NaN tempo detectable.
export async function strictBgmSourcingPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !slug(params.creatorId, 48)
      || !textGate(params.title, 140)
      || !textGate(params.licence, 80)
      || !['by', 'by-sa', 'cc0'].includes(params.licenceCode as string)
      || !['personal', 'agency'].includes(params.mode as string)
      || !Number.isInteger(params.candidateCount)
      || !numIn(params.candidateCount, 1, 24)
      || !numIn(params.durationSec, 8, 1200)
      || !numIn(params.bpm, 50, 180)
      || !numIn(params.bpmConfidence, 0, 1)
      || !Number.isInteger(params.beatCount)
      || !numIn(params.beatCount, 0, 200)) {
      return block(['bgm sourcing corrupt/traversal/echo/unbounded — owner joins an unchecked ../../ creatorId into the cache path and writes outside dataRoot, mints commercialAllowed from a forged CC0 label over a by-nc-nd code, keeps 2000 results with 50k guarantee-phone attribution and durationSec 1e12, and calls NaN tempo detectable']);
    }
    const parsed = parseOpenverseAudioResults({
      results: Array.from({ length: params.candidateCount as number }, (_, i) => ({
        id: `track${i}`, title: params.title,
        url: 'https://example.com/track.mp3',
        license: params.licenceCode, license_version: '4.0',
        duration: (params.durationSec as number) * 1000,
      })),
    });
    const ranked = rankBgmCandidates(parsed, {
      mode: params.mode as 'personal' | 'agency',
      reelDurationSec: 30, mood: 'calm',
    });
    const tempo = assessTempoDetectability({
      bpm: params.bpm as number,
      bpmConfidence: params.bpmConfidence as number,
      beatTimestampsSec: Array.from(
        { length: params.beatCount as number }, (_, i) => i * 0.5),
    } as never);
    const value = {
      parsed: parsed.length, ranked: ranked.length,
      licence: ranked[0]?.licence ?? null,
      tempoDetectable: tempo.detectable,
      creatorId: params.creatorId,
    };
    if (!outGate(value, 10_000)) return block(['bgm sourcing withheld']);
    return pass(value, ['dry parse/rank/tempo plan only — no search, download or provider call; licence carried verbatim, never cleared']);
  }, 'bgm sourcing corrupt (throwing input) — withheld');
}

// 2. multiLlm — 16 un-quota'd provider calls, guarantee-phone
// prompt to paid seats, reserveAttempt quota bypass, forged
// usage tokens / 5M text verbatim.
export async function strictMultiLlmPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !textGate(params.prompt, 4000)
      || !slug(params.stage, 48)
      || !slug(params.accountId, 48)
      || typeof params.hasImages !== 'boolean'
      || !Number.isInteger(params.imageCount)
      || !numIn(params.imageCount, 0, 2)
      || (params.hasImages as boolean) !== ((params.imageCount as number) > 0)
      || !numIn(params.timeoutMs, 1000, 60_000)
      || !numIn(params.budgetMs, 1500, 120_000)
      || !['generation', 'vision', 'critique'].includes(params.quotaLane as string)
      || 'reserveAttempt' in params
      || 'geminiResponseSchema' in params) {
      return block(['multi-llm corrupt/quota/echo/unbounded — owner fires 16 provider calls (8 seats x retry) with no quota reservation on non-Gemini seats, sends a 50k guarantee-phone prompt to paid seats, lets a forged reserveAttempt bypass Gemini quota, and returns forged usage tokens and 5M-char text verbatim']);
    }
    const value = {
      stage: params.stage,
      modelOrder: geminiModelOrder(params.hasImages as boolean),
      cloudflareHost: new URL(cloudflareChatUrl(params.accountId as string)).hostname,
      timeoutMs: params.timeoutMs, budgetMs: params.budgetMs,
      quotaLane: params.quotaLane, imageCount: params.imageCount,
      maxSeats: 2,
    };
    if (!outGate(value, 10_000)) return block(['multi-llm withheld']);
    return pass(value, ['dry seat plan only — no provider call, quota untouched, prompt never sent']);
  }, 'multi-llm corrupt (throwing input) — withheld');
}

// 3. bgmArranger — guarantee/clearance licence laundered to
// commercialAllowed, preFilter ffmpeg injection, unbounded
// envelope, error/getter echo.
export async function strictBgmArrangePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !['tonal_buildup', 'diegetic_arc', 'straight'].includes(params.intro as string)
      || !numIn(params.reelDurationSec, 1, 180)
      || !textGate(params.licenceNote, 160)
      || typeof params.commercialAllowed !== 'boolean'
      || !Number.isInteger(params.envelopePoints)
      || !numIn(params.envelopePoints, 1, 24)
      || !slug(params.musicLabel, 32)
      || !slug(params.voiceLabel, 32)
      || !slug(params.outLabel, 32)
      || new Set([params.musicLabel, params.voiceLabel, params.outLabel]).size !== 3) {
      return block(['bgm arrange corrupt/licence/echo/unbounded — owner launders all-rights-cleared guarantee-phone licence text (100k verbatim) into commercialAllowed:true, splices an arbitrary movie=/etc/passwd preFilter into ffmpeg over an https input at -ss 1e12, and builds a 753k envelope from 20000 points']);
    }
    const graph = buildBgmFilterGraph({
      intro: params.intro as 'tonal_buildup' | 'diegetic_arc' | 'straight',
      reelDurationSec: params.reelDurationSec as number,
      licenceNote: params.licenceNote as string,
      commercialAllowed: params.commercialAllowed as boolean,
    });
    const envelope = buildGainEnvelopeExpr(Array.from(
      { length: params.envelopePoints as number },
      (_, i) => ({ t: i * 0.5, gain: 0.5 })));
    const fragment = buildSidechainDuckFragment({
      musicLabel: `[${params.musicLabel as string}]`,
      voiceLabel: `[${params.voiceLabel as string}]`,
      outLabel: `[${params.outLabel as string}]`,
    });
    const value = {
      intro: graph.intro, graphChars: graph.filterComplex.length,
      envelopeChars: envelope.length, fragmentChars: fragment.length,
      licenceNote: graph.licenceNote,
      commercialAllowed: graph.commercialAllowed,
    };
    if (!outGate(value, 10_000)) return block(['bgm arrange withheld']);
    return pass(value, ['dry graph builders only — no ffmpeg run, licence verbatim, arranging never clears rights']);
  }, 'bgm arrange corrupt (throwing input) — withheld');
}

// 4. memeCard — guarantee-phone template + secret-query URL
// valid, shared cache poisoning, unbounded point sourcing
// echo, dash/https crop paths to ffprobe.
export async function strictMemeCardPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !slug(params.templateId, 32)
      || !textGate(params.templateName, 120)
      || !textGate(params.pointLabel, 200)
      || !Number.isInteger(params.width)
      || !numIn(params.width, 1, 4000)
      || !Number.isInteger(params.height)
      || !numIn(params.height, 1, 4000)
      || !Number.isInteger(params.limit)
      || !numIn(params.limit, 1, 8)
      || !Number.isInteger(params.pointCount)
      || !numIn(params.pointCount, 1, 12)) {
      return block(['meme card corrupt/echo/unbounded — owner accepts a guarantee-phone template name/id with a 50k ?key=secret URL, returns shared cache selections a caller can poison, throws echo on getters/non-string text, runs 200 points into 443k of guarantee-phone notes, and hands --help/https paths to ffprobe']);
    }
    const catalogue = sanitizeMemeTemplates([{
      id: params.templateId, name: params.templateName,
      url: `https://i.imgflip.com/${params.templateId as string}.jpg`,
      width: params.width, height: params.height,
    }]);
    if (catalogue.length !== 1) return block(['meme card withheld — template invalid']);
    const point = { label: params.pointLabel as string };
    const intents = detectMemeIntents(point);
    // Deep-copy selections: owner cache objects are shared.
    const selections = JSON.parse(JSON.stringify(
      rankMemeTemplatesForPoint(catalogue, point, params.limit as number),
    )) as Array<{ intent: string; score: number }>;
    const value = {
      intents: intents.length,
      selections: selections.map((s) => ({ intent: s.intent, score: s.score })),
      licence: 'licence unknown', pointCount: params.pointCount,
    };
    if (!outGate(value, 10_000)) return block(['meme card withheld']);
    return pass(value, ['dry rank only — no fetch/download, licence unknown verbatim, approval gate is the control']);
  }, 'meme card corrupt (throwing input) — withheld');
}

export const BATCH83_OWNER_FIXES: string[] = [
  '1. bgmSourcing: slug-validate creatorId and confine the cache path under dataRoot (../../escape83 writes outside it today); re-derive commercialAllowed from licence code+label agreement and the requested mode at download (a forged CC0 label over a by-nc-nd code mints commercial today); bound parse results/fields/genres and screen guarantee/clearance/phone text (2000 results, 5k ids, 50k attribution, durationSec 1e12, javascript: source page, ?key= creator URL today); assessTempoDetectability must reject NaN/out-of-range bpm/confidence and corrupt beat markers (NaN detectable, 99900% confidence today); bound rank candidates and fail closed on getters (20000 ranked, getter echo today); integer-bound pageSize/timeout (page_size=NaN today) and screen query/title/error echo under forged clocks/budgets (2999 + Infinity, guarantee-phone failures today); pickReusableLicensedBgm must validate provenance/clock (forged CC0 guarantee-phone asset dated 2999 picked today).',
  '2. multiLlm: reserve quota (or an explicit seat budget) for EVERY seat, not only Gemini (one call fires 16 provider calls — 8 seats x retry — today); screen/bound the prompt before any seat and never fan sensitive text to paid seats by default (50k guarantee-phone prompt sent to all seats today); reserveAttempt must be an owner-issued reservation, not a caller forgery (allowed:true bypasses Gemini quota today), and quotaLane none must stay unreachable from pipeline params; validate provider usage tokens and bound response text (-5/1e12/NaN/Infinity tokens and 5M-char text verbatim today); slug-screen account ids (phone-number Cloudflare account id today) and bound imageParts total bytes against the reservation.',
  '3. bgmArranger: resolveLicence must screen guarantee/clearance/phone/secret text and bound licenceNote before any commercial claim (all-rights-cleared guarantee-phone and 100k guarantee-Bengali-phone notes launder to commercialAllowed:true verbatim today); measureAudioSegmentDb must allowlist preFilter and refuse dash/URL paths and corrupt seeks (movie=/etc/passwd spliced into ffmpeg, https input, -ss 1e12 today); arrangeBgm must refuse dash/URL music/output paths and redact path echo; bound envelope/duck/beat/voice-window inputs (20000 points build a 753k expression today); redact intro/duration error echo and fail closed on getters (5k guarantee-phone echo, licenceNote getter throw today).',
  '4. memeCard: isValidMemeTemplate must screen guarantee/clearance/phone names/ids and bound/reject query-bearing URLs (guarantee-phone template with 50k ?key=secret URL valid today); rank cache must return copies, never shared selections (caller poisoning served to the next caller today), with a collision-safe key; bound point text and fail closed on getters/non-string fields (throw echo today); sourceMemeCardsForPoints must bound points/notes and screen label/error echo under forged clocks (200 points, 401 notes, 443k guarantee-phone chars, 2999 clock today); cropMemeCardBlankPanel must refuse dash/URL paths, bound timeout and probe dims before ffprobe/ffmpeg (--help and https paths handed to ffprobe today); fetchImgflipMemes must bound cache-file size and reject forged future clocks/success:false catalogues.',
];

export type Batch83QuotaLane = 'critique' | 'generation';
export interface Batch83QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch83QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch83QuotaLane[], licenceNote: string): Batch83QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH83_HUNT_QUALITY_SPECS: Batch83QualitySpec[] = [
  spec('puffin-burrow-emerge-reveal', 'hook/creator material',
    ['critique'], 'creator-owned puffin footage; any stock licence verbatim, never cleared'),
  spec('redwood-canopy-mist-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned redwood footage; any stock licence verbatim, never cleared'),
  spec('foxglove-bell-open-reveal', 'hook/saveability',
    ['critique'], 'creator-owned foxglove footage; any stock licence verbatim, never cleared'),
  spec('snowmelt-rill-sparkle-reveal', 'originality/retention',
    ['critique'], 'creator-owned snowmelt footage; any stock licence verbatim, never cleared'),
];
