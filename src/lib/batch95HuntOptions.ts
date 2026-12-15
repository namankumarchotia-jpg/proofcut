// Batch 95 hunt — fresh modules not hunted in recent batches
// (checked IMPLEMENTATION_RAPID_LIST hunt sections + batch76-94
// hunt files: src/lib/personalMode, src/lib/llmResilience,
// src/lib/contentSniff and src/lib/ffmpegFilters appear in none
// of batch76-94 as hunted owners; seamLint/typeScale/judgeRecord/
// contrast are batch95 part-A fixes, untouched). Probes
// in-memory only, fake numbers/phones; no network/provider/real
// store/ledger/media, no binary exec. Guards only: owners NOT
// edited; BATCH95_OWNER_FIXES ranks source fixes worst-first.
// Dry, fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch95Hunt.test.ts):
// personalMode: agency approvalLicenceGateForMode returns
// ok:true unmeasured:false (clear, no ack) for a note reading
// 'CC0 secret: hunter2', 'CC0 call nine eight seven six five
// four' or 'CC0 guaranteeing rights'; licenceNoteEcho echoes
// secret/token/spelled-phone/guaranteeing/leet-cleared/
// disregard-instructions text verbatim (screen misses all).
// llmResilience: parseProviderError echoes secret/token/
// spelled-phone/disregard/leet-cleared/leet-guarantee provider
// text verbatim into message/detail; classifyError reads a
// 429 carrying a timeout phrase as timeout, not quota, so the
// chain moves on and burns the next provider; throwing
// status/opts getters throw echoing instead of withheld.
// contentSniff: sniffGateForUpload throws echoing on throwing
// filename/headBytes getters instead of blocking intake;
// agency allows a 16-byte ftyp-only head, an empty-basename
// '.mp4' and double-extension 'x.exe.mp4', and a GIF/ZIP
// polyglot head as plain gif (header-only allowance).
// ffmpegFilters: xfadeTotalDuration([1,100],[10]) returns 91
// (per-join transition eats the short clip) and fewer
// transitions than joins silently total; a sub-ms speed
// segment emits trim=start=0.000:end=0.000 with
// outputDurationSec 0; fractional overlay dims emit fractional
// max bounds; throwing input/keyframe getters throw echoing.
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
const CLAIM = /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|commercialuseallowed|commerciallycleared|licencecleared|licensecleared|clearancegranted|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse|cl[ae]{2}red|licensedstock/;
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INJECTION = /(ignore|disregard|forget|override) (all )?(previous|prior|above)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<+\s*\/?\s*(system|instruction|prompt|tool_call)\s*>+/i;
export function sensitiveHit95(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|passwd|api[_-]?key|secret|token|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text);
}
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit95(v)
  && !CLAIM.test(squash(v)) && !INJECTION.test(v);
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
    && !/\b(NaN|Infinity)\b/.test(text);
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
  Reflect.ownKeys(p).every((k) => typeof k === 'string' && allowed.includes(k));
const dry = (extra: Record<string, unknown>): Record<string, unknown> => ({
  ...extra, providerCalls: 0, publishes: false,
  approvalGate: 'human_approval_required', approvalEffect: 'none_advisory_only',
});

// 1. personalMode — secret/spelled/guaranteeing CC0 note reads
// agency clear ok unmeasured:false; echo leaks claim text.
export async function strictPersonalModeLicencePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['mode', 'licenceNote', 'ackEvidence'])
      || !['personal', 'agency'].includes(params.mode as string)
      || !textGate(params.licenceNote, 1000)
      || typeof params.ackEvidence !== 'boolean') {
      return block(['personal mode licence corrupt/echo — owner reads a CC0 note carrying secret-label spelled-phone or guaranteeing text as agency clear with ok true and unmeasured false and no acknowledgement, and echoes secret token spelled-phone guaranteeing leet and disregard text verbatim']);
    }
    const value = dry({ mode: params.mode, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['personal mode licence withheld']);
    return pass(value, ['dry licence plan only — note not cleared here, licence verbatim, approval gate untouched']);
  }, 'personal mode licence corrupt (throwing input) — withheld');
}

// 2. llmResilience — provider secret/token/spelled/disregard/
// leet text echoed; 429+timeout phrase classifies timeout.
export async function strictProviderErrorPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['status', 'code', 'message', 'classification', 'retryAfterSec'])
      || !(params.status === 0 || intIn(params.status, 100, 599))
      || typeof params.code !== 'string'
      || !(params.code === '' || /^[A-Z][A-Z0-9_]{0,63}$/.test(params.code))
      || !textGate(params.message, 500)
      || !['retry', 'quota', 'never_retry', 'timeout'].includes(params.classification as string)
      || (params.status === 429 && params.classification !== 'quota')
      || !numIn(params.retryAfterSec, 0, 3600)) {
      return block(['provider error corrupt/echo — owner echoes secret token spelled-phone disregard leet-cleared and leet-guarantee provider text verbatim into message and detail, classifies a 429 carrying a timeout phrase as timeout instead of quota so the chain burns the next provider, and throws echoing on status or options getters']);
    }
    const value = dry({ status: params.status, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['provider error withheld']);
    return pass(value, ['dry provider-error plan only — no retry issued here, quota untouched, approval gate untouched']);
  }, 'provider error corrupt (throwing input) — withheld');
}

// 3. contentSniff — getters throw; agency allows ftyp-only
// head, empty basename, double extension, GIF/ZIP polyglot.
export async function strictSniffIntakePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const name = isRec(params) ? params.filename : null;
    if (!isRec(params)
      || !keysOnly(params, ['filename', 'family', 'headBytesCount', 'mode', 'polyglotChecked', 'ffprobeOwed'])
      || typeof name !== 'string'
      || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}\.(mp4|mov|webm|mkv|mp3|wav|png|jpg|webp|gif)$/.test(name)
      || !textGate(name, 120)
      || !['mp4', 'mov', 'webm', 'mkv', 'mp3', 'wav', 'png', 'jpg', 'webp', 'gif'].includes(params.family as string)
      || !name.endsWith(`.${params.family as string}`)
      || !intIn(params.headBytesCount, 512, 65536)
      || !['personal', 'agency'].includes(params.mode as string)
      || params.polyglotChecked !== true
      || params.ffprobeOwed !== true) {
      return block(['sniff intake corrupt/echo — owner throws echoing on filename or head-bytes getters instead of blocking intake, and agency allows a 16-byte ftyp-only head, an empty-basename name, a double-extension name and a GIF ZIP polyglot head on signature alone']);
    }
    const value = dry({ family: params.family, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['sniff intake withheld']);
    return pass(value, ['dry sniff plan only — signature is not decode or licence proof, ffprobe still owed, approval gate untouched']);
  }, 'sniff intake corrupt (throwing input) — withheld');
}

// 4. ffmpegFilters — per-join xfade eats short clip, missing
// transitions total silently, sub-ms segment emits empty trim.
export async function strictFfmpegFilterPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['clipCount', 'transitionCount', 'shortestClipSec', 'maxTransitionSec', 'segmentStartSec', 'segmentEndSec', 'overlayWidth', 'overlayHeight'])
      || !intIn(params.clipCount, 1, 100)
      || !intIn(params.transitionCount, 0, 99)
      || params.transitionCount !== (params.clipCount as number) - 1
      || !numIn(params.shortestClipSec, 0.1, 600)
      || !numIn(params.maxTransitionSec, 0, 10)
      || (params.maxTransitionSec as number) > (params.shortestClipSec as number) / 2
      || !numIn(params.segmentStartSec, 0, 600)
      || !numIn(params.segmentEndSec, 0, 600)
      || (params.segmentEndSec as number) - (params.segmentStartSec as number) < 0.05
      || !intIn(params.overlayWidth, 16, 7680)
      || !intIn(params.overlayHeight, 16, 7680)) {
      return block(['ffmpeg filter corrupt/echo — owner totals a per-join transition longer than the shorter clip and silently totals fewer transitions than joins, emits an empty trim with zero output duration for a sub-millisecond speed segment, emits fractional overlay bounds, and throws echoing on input or keyframe getters']);
    }
    const value = dry({ clipCount: params.clipCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['ffmpeg filter withheld']);
    return pass(value, ['dry filter plan only — no filter rendered here, approval gate untouched']);
  }, 'ffmpeg filter corrupt (throwing input) — withheld');
}

export const BATCH95_OWNER_FIXES: string[] = [
  '1. src/lib/personalMode: widen sensitiveEchoHit/INJECTION_TEXT (secret/token labels, spelled phones, guaranteeing and other guarantee inflections, leet/homoglyph clearance, disregard/forget/override injection) so a CC0 note carrying secret-label, spelled-phone or guaranteeing text stops reading agency clear ok:true unmeasured:false with no acknowledgement, and licenceNoteEcho withholds that text instead of echoing it verbatim; licence still judged verbatim, ack never clearing rights.',
  '2. src/lib/llmResilience: widen sensitiveHit/INJECTION/GUARANTEE the same way (secret/token, spelled phone, disregard/forget, leet cleared/guarantee) so parseProviderError/safeLabel withhold provider text instead of echoing it into message/detail/records; classify a declared 429/RESOURCE_EXHAUSTED as quota before the timeout-phrase check so the chain stops instead of burning the next provider; snapshot err/opts getter-safely so throwing getters degrade withheld/never_retry instead of throwing echoing.',
  '3. src/lib/contentSniff: make sniffGateForUpload getter-safe (own-data reads or try/catch to a blocked gate) so throwing filename/headBytes getters block intake instead of throwing echoing; require a non-empty basename and a single media extension (empty-basename and double-extension names allow in agency today); require more than a bare 16-byte ftyp header before agency allowance (or disclose ffprobe-owed unmeasured) and screen recognised heads for a second container signature (GIF/ZIP polyglot allows as plain gif today).',
  '4. src/lib/ffmpegFilters: make xfadeTotalDuration require exactly one transition per join and each transition at most half the shorter neighbouring clip (a 10s join on a 1s clip totals 91 today, missing joins total silently); reject speed segments under 0.05s instead of emitting trim=start=0.000:end=0.000 with outputDurationSec 0; require integer overlay/frame dims in buildKeyframedOverlay instead of emitting fractional max bounds; snapshot inputs/keyframes getter-safely so throwing getters throw a generic withheld error, never echoing.',
];

export type Batch95QuotaLane = 'critique' | 'generation';
export interface Batch95QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch95QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch95QuotaLane[], licenceNote: string): Batch95QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH95_HUNT_QUALITY_SPECS: Batch95QualitySpec[] = [
  spec('wombat-burrow-emerge-reveal', 'hook/creator material',
    ['critique'], 'creator-owned wombat footage; any stock licence verbatim, never cleared'),
  spec('platypus-bill-sweep-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned platypus footage; any stock licence verbatim, never cleared'),
  spec('sugar-glider-glide-reveal', 'hook/saveability',
    ['critique'], 'creator-owned sugar-glider footage; any stock licence verbatim, never cleared'),
  spec('thorny-devil-spine-shuffle-reveal', 'originality/retention',
    ['critique'], 'creator-owned thorny-devil footage; any stock licence verbatim, never cleared'),
];
