// Batch 84 hunt — fresh modules not hunted in batches 39-83
// (checked every batch*HuntOptions import: server/videoLearning,
// server/providers, server/geminiPipeline and server/hookVariants
// appear in none of them; the avoid list — bgmSourcing, multiLlm,
// quotaBudget, providerVerification et al. — all skipped).
// Probes in-memory / temp-dir only, fake numbers/keys/clients/
// fetch; provider-health path pointed at a temp file, no network,
// provider, real cache/store/ledger or real media. Guards only:
// owners NOT edited; BATCH84_OWNER_FIXES ranks source fixes
// worst-first. Dry, fail-closed, providerCalls 0, publishes
// false, licence verbatim, approval gate untouched. Options
// NAMES ONLY.
// Probed real defects (evidence in batch84Hunt.test.ts):
// videoLearning analyzeVideoWithGemini uploads ANY local file
// path to the Gemini Files API when a caller mimeType overrides
// the extension (a temp secret.txt went up as video/mp4), with
// caller-forged reserveAttempt/reserveFilesApiCall/quotaRemaining
// bypassing every quota lane, maxFilePolls 100000 driving 300
// files.get polls, unbounded base64 written to temp then
// uploaded (2MB fake accepted, no cap in code), inferVideoMimeType
// returning a 5k guarantee-phone video/* string verbatim, and a
// missing-file error echoing a 5k guarantee-phone path.
// providers setCachedProviderProbe accepts a forged openverse
// row (status Working, checkedAt 2999) that getAllProvidersStatus
// then serves as live health; probeSingleProvider echoes a 5k
// guarantee-phone unknown id, returns Instagram username/error
// guarantee-phone text verbatim in detail, and has no quota/
// rate reservation at all (repeated probes = repeated calls).
// geminiPipeline parseGeminiApiError returns forged status
// 99999, a guarantee-phone code and a 50k guarantee-Bengali-phone
// message verbatim, 500 quota violations into a 25k detail and
// retryAfterSec 999999999; getters throw echo; probeGeminiConnection
// runs 4 calls on a forged reserveAttempt, echoes 20k
// guarantee-Bengali-phone error detail, reports 99999 grounding
// chunks and a guarantee-phone TTS mimeType; generateTtsPreview
// sends guarantee-phone sample text on a forged reservation.
// hookVariants buildHookVariantPrompt embeds guarantee-phone
// hook/buyerDetail for the provider, parseProviderHooks admits
// a call-<phone> guaranteed hook when buyerDetail carries the
// phone+guarantee, generateHookVariants returns a 20k
// guarantee-phone provider/model label verbatim in note and
// variants (60k result), and input getters throw echo.
import {
  inferVideoMimeType, MAX_FILE_ACTIVE_POLLS, VIDEO_ANALYSIS_MODELS,
} from '../../server/videoLearning';
import { getAllProvidersStatus } from '../../server/providers';
import {
  FALLBACK_TEXT_MODEL, getKeySourceStatus, parseGeminiApiError,
  TEXT_MODEL, TTS_MODEL,
} from '../../server/geminiPipeline';
import {
  buildHookVariantPrompt, parseProviderHooks,
} from '../../server/hookVariants';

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
export function sensitiveHit84(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit84(v)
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




// 1. videoLearning — arbitrary local file uploaded to Files
// API via mime override, forged quota seams, poll flood,
// unbounded base64, mime/path echo.
const VIDEO_MIME: Record<string, string> = {
  '.mp4': 'video/mp4', '.mov': 'video/quicktime',
  '.mpeg': 'video/mpeg', '.mpg': 'video/mpeg',
  '.avi': 'video/x-msvideo', '.flv': 'video/x-flv',
  '.webm': 'video/webm', '.wmv': 'video/x-ms-wmv',
  '.3gp': 'video/3gpp',
};
export async function strictVideoLearningPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !textGate(params.sourceLabel, 120)
      || !['youtube', 'local', 'base64'].includes(params.sourceKind as string)
      || !slug(params.youtubeId, 32)
      || typeof params.fileExt !== 'string'
      || !(params.fileExt in VIDEO_MIME)
      || params.mimeType !== VIDEO_MIME[params.fileExt as string]
      || !Number.isInteger(params.byteCount)
      || !numIn(params.byteCount, 1, 52_428_800)
      || !Number.isInteger(params.pollCount)
      || !numIn(params.pollCount, 1, MAX_FILE_ACTIVE_POLLS)
      || !numIn(params.pollIntervalMs, 500, 10_000)
      || !['video_learning', 'sweep_ml'].includes(params.quotaLane as string)
      || 'filePath' in params || 'base64Data' in params
      || 'reserveAttempt' in params || 'reserveFilesApiCall' in params
      || 'quotaRemaining' in params || 'filesApiRemaining' in params
      || 'clientFactory' in params || 'maxFilePolls' in params) {
      return block(['video learning corrupt/path/quota/echo/unbounded — owner uploads any local file path to the Gemini Files API when a caller mimeType overrides the extension (secret.txt as video/mp4), accepts forged reserve/quota seams, drives 300 polls from maxFilePolls 100000, writes unbounded base64 to temp, and echoes 5k guarantee-phone mime/path text']);
    }
    const mime = inferVideoMimeType(`clip${params.fileExt as string}`, params.mimeType as string);
    if (mime !== params.mimeType) return block(['video learning withheld — mime mismatch']);
    const value = {
      sourceKind: params.sourceKind,
      youtubeHost: params.sourceKind === 'youtube' ? 'www.youtube.com' : null,
      mimeType: mime, byteCount: params.byteCount,
      pollCount: params.pollCount, quotaLane: params.quotaLane,
      models: [...VIDEO_ANALYSIS_MODELS],
      licence: 'licence unknown',
    };
    if (!outGate(value, 10_000)) return block(['video learning withheld']);
    return pass(value, ['dry analysis plan only — no upload, poll or provider call; reference licence unknown verbatim, approval gate is the control']);
  }, 'video learning corrupt (throwing input) — withheld');
}

// 2. providers — forged Working cache row served as live
// health (checkedAt 2999), unknown-id / Instagram detail echo,
// no probe quota reservation.
export async function strictProviderProbePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !slug(params.providerId, 32)
      || !['platform', 'user_env'].includes(params.keySource as string)
      || !Number.isInteger(params.probeCount)
      || !numIn(params.probeCount, 1, 3)
      || 'fetchImpl' in params || 'setCachedProviderProbe' in params
      || 'detail' in params || 'status' in params
      || 'checkedAt' in params) {
      return block(['provider probe corrupt/echo/quota — owner caches a forged Working row dated 2999 and serves it as live health, echoes a 5k guarantee-phone unknown provider id and Instagram username/error detail verbatim, and reserves no quota before repeated live probes']);
    }
    const row = getAllProvidersStatus(params.keySource as 'platform' | 'user_env')
      .find((p) => p.id === params.providerId);
    if (!row) return block(['provider probe withheld — unknown provider']);
    const checkedMs = Date.parse(row.checkedAt);
    if (!Number.isFinite(checkedMs) || checkedMs < Date.parse('2020-01-01')
      || checkedMs > Date.now() + 300_000
      || !['Working', 'Failed', 'Unavailable', 'Needs key',
        'Not connected yet', 'Not set — intentionally skipped'].includes(row.status)
      || typeof row.configured !== 'boolean'
      || !textGate(row.detail, 600)) {
      return block(['provider probe withheld — cached health row is forged/corrupt (future checkedAt or unscreened detail); re-probe before trusting Working']);
    }
    const value = {
      providerId: row.id, configured: row.configured,
      status: row.status, probeCount: params.probeCount,
      keySource: params.keySource,
    };
    if (!outGate(value, 10_000)) return block(['provider probe withheld']);
    return pass(value, ['dry status read only — no live probe, cache write or provider call; Working is never minted here']);
  }, 'provider probe corrupt (throwing input) — withheld');
}

// 3. geminiPipeline — forged status/code/message verbatim,
// quota-detail flood, probe/TTS reserve forgery + echo.
export async function strictGeminiPipelinePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !slug(params.stage, 48)
      || !['platform', 'user_env'].includes(params.keySource as string)
      || !textGate(params.sampleText, 220)
      || !['Charon', 'Kore', 'Puck', 'Fenrir', 'Aoede', 'Zephyr'].includes(params.voiceName as string)
      || !Number.isInteger(params.errorStatus)
      || !numIn(params.errorStatus, 400, 599)
      || !['RESOURCE_EXHAUSTED', 'UNAVAILABLE', 'DEADLINE_EXCEEDED',
        'PERMISSION_DENIED', 'NOT_FOUND', 'INVALID_ARGUMENT',
        'INTERNAL_ERROR'].includes(params.errorCode as string)
      || !numIn(params.retryAfterSec, 0, 3600)
      || !Number.isInteger(params.probeCount)
      || !numIn(params.probeCount, 1, 4)
      || 'reserveAttempt' in params || 'aiClient' in params
      || 'ttsClient' in params || 'message' in params) {
      return block(['gemini pipeline corrupt/quota/echo/unbounded — owner returns forged status 99999 with a guarantee-phone code and 50k guarantee-Bengali-phone message verbatim, floods detail with 500 quota violations and retryAfterSec 999999999, runs 4 probe calls and TTS on forged reservations, and echoes guarantee-phone error/mime/sample text']);
    }
    const parsed = parseGeminiApiError(Object.assign(
      new Error('provider error'),
      { status: params.errorStatus, code: params.errorCode },
    ));
    const keys = getKeySourceStatus();
    const value = {
      stage: params.stage, models: [TEXT_MODEL, FALLBACK_TEXT_MODEL, TTS_MODEL],
      voiceName: params.voiceName, probeCount: params.probeCount,
      errorStatus: parsed.httpStatus, errorCode: parsed.code,
      retryAfterSec: params.retryAfterSec,
      platformConfigured: keys.platform.configured,
      userConfigured: keys.user_env.configured,
    };
    if (!outGate(value, 10_000)) return block(['gemini pipeline withheld']);
    return pass(value, ['dry pipeline plan only — no probe, TTS or provider call, quota untouched, keys masked presence only']);
  }, 'gemini pipeline corrupt (throwing input) — withheld');
}

// 4. hookVariants — guarantee-phone prompt fan-out, phone
// hook admitted via buyerDetail, provider-label echo, getters.
export async function strictHookVariantPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !textGate(params.hook, 140)
      || !textGate(params.title, 140)
      || !textGate(params.topic, 140)
      || !textGate(params.buyerDetail, 300)
      || !textGate(params.variant, 140)
      || !slug(params.provider, 32)
      || !slug(params.model, 48)
      || !Number.isInteger(params.maxTitleChars)
      || !numIn(params.maxTitleChars, 1, 140)
      || 'callProvider' in params || 'isConfigured' in params) {
      return block(['hook variants corrupt/echo/unbounded — owner embeds guarantee-phone hook/buyerDetail in the provider prompt, admits a call-phone guarantee hook when buyerDetail carries the phone, returns a 20k guarantee-phone provider/model label verbatim in a 60k result, and throws echo on input getters']);
    }
    const input = {
      hook: params.hook as string, title: params.title as string,
      topic: params.topic as string,
      buyerDetail: params.buyerDetail as string,
      maxTitleChars: params.maxTitleChars as number,
    };
    const promptChars = buildHookVariantPrompt(input).length;
    const hooks = parseProviderHooks(
      JSON.stringify({ hooks: [params.variant] }), input);
    if (hooks.length !== 1) {
      return block(['hook variants withheld — variant not admitted by the figure/cap ledger']);
    }
    const value = {
      hooks, promptChars,
      provider: params.provider, model: params.model,
      maxTitleChars: params.maxTitleChars,
    };
    if (!outGate(value, 10_000)) return block(['hook variants withheld']);
    return pass(value, ['dry prompt/parse plan only — no provider call; picking a hook resets approval']);
  }, 'hook variants corrupt (throwing input) — withheld');
}

export const BATCH84_OWNER_FIXES: string[] = [
  '1. videoLearning: confine filePath to staged creator storage and bind mimeType to the file extension/content, never a caller override (any local file — secret.txt as video/mp4 — uploads to the Gemini Files API today); reserveAttempt/reserveFilesApiCall/quotaRemaining/filesApiRemaining must be owner-issued, not caller forgeries (allowed:true/Infinity bypass every lane today); clamp maxFilePolls to MAX_FILE_ACTIVE_POLLS and pollIntervalMs to a sane floor (100000 drives 300 files.get polls today); cap base64Data/file size before temp write and upload (unbounded today, 2MB fake accepted); inferVideoMimeType must allowlist exact video mimes (5k guarantee-phone video/* verbatim today); redact missing-path and uploaded name/uri echo (5k guarantee-phone path in the error today); fail closed on input getters.',
  '2. providers: setCachedProviderProbe/cacheProviderProbe must validate id/status/checkedAt/latency/httpStatus and screen detail before caching or persisting (a forged Working row dated 2999 is served as live health today); getAllProvidersStatus must drop future-dated or unscreened cached rows instead of trusting them; probeSingleProvider must slug-screen providerId and redact unknown-id echo (5k guarantee-phone id thrown verbatim today), screen Instagram username/error and every probe error detail before return/cache (guarantee-phone detail verbatim today), and reserve quota/rate budget before each live probe (no reservation today — repeated probes are repeated provider calls).',
  '3. geminiPipeline: parseGeminiApiError must bound/screen message/detail/code, clamp httpStatus to a real range and retryAfterSec to a sane cap, and bound quota violations (status 99999, guarantee-phone code, 50k guarantee-Bengali-phone message, 500 violations/25k detail, retryAfterSec 999999999 today); fail closed on error getters (throw echo today); probeGeminiConnection/generateTtsPreview reserveAttempt must be owner-issued (forged allowed:true runs 4 probe calls and TTS today), screen sampleText before sending (guarantee-phone text sent today), and bound/screen probe detail, grounding chunk counts and TTS mimeType (20k error detail, 99999 chunks, guarantee-phone mime today).',
  '4. hookVariants: screen hook/title/topic/buyerDetail for guarantee/clearance/phone/secret text before buildHookVariantPrompt sends them to a provider (guarantee-phone fields embedded today); admitted() must never admit phone/guarantee hooks merely because buyerDetail carries them (call-phone guaranteed hook admitted today); generateHookVariants must slug-bound provider/model labels before note/variants (20k guarantee-phone label, 60k result today) and bound input field lengths in cleanInput; fail closed on input/result getters (throw echo today).',
];

export type Batch84QuotaLane = 'critique' | 'generation';
export interface Batch84QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch84QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch84QuotaLane[], licenceNote: string): Batch84QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH84_HUNT_QUALITY_SPECS: Batch84QualitySpec[] = [
  spec('badger-sett-emerge-reveal', 'hook/creator material',
    ['critique'], 'creator-owned badger footage; any stock licence verbatim, never cleared'),
  spec('lynx-snow-trail-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned lynx footage; any stock licence verbatim, never cleared'),
  spec('orchid-bee-arrive-reveal', 'hook/saveability',
    ['critique'], 'creator-owned orchid footage; any stock licence verbatim, never cleared'),
  spec('cave-swift-exit-reveal', 'originality/retention',
    ['critique'], 'creator-owned cave-swift footage; any stock licence verbatim, never cleared'),
];
