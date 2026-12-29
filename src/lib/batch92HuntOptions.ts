// Batch 92 hunt — fresh modules not hunted in recent batches
// (checked IMPLEMENTATION_RAPID_LIST hunt sections + batch76-91
// hunt files: server/batch31RenderPlanConsume,
// server/ownerTextScreen, desktop/bridgeArgs and
// desktop/mainGuards appear in none of them as hunted owners;
// ownerTextScreen/bridgeArgs/mainGuards were created by the
// batch88-89 owner fixes and never hunted themselves; the
// batch91 set costCalculator/assetRegistry/mediaSourcing/
// composerHandoff is being fixed in parallel and untouched).
// Probes in-memory only, fake numbers/phones; no network/
// provider/real store/ledger/media, no binary exec.
// Guards only: owners NOT edited; BATCH92_OWNER_FIXES ranks
// source fixes worst-first. Dry, fail-closed, providerCalls 0,
// publishes false, licence verbatim, approval gate untouched.
// Options NAMES ONLY.
// Probed real defects (evidence in batch92Hunt.test.ts):
// batch31RenderPlanConsume: mode 'Agency'/'garbage' is neither
// agency nor personal, so a passed-in unrecomputed plan AND an
// absent (unmeasured) plan both read allowed:true status 200 —
// the agency pre-render gate is bypassed by a mode spelling;
// sealedAt accepts '2999-01-01' and 'not-a-date' verbatim into
// the manifest seal; an empty-steps plan verdict 'pass' passes;
// personal mode allows movie=/etc/passwd, sendcmd=f=/etc/passwd
// and drawtext guarantee/phone fragments (fragmentSyntaxBlock
// only screens shell metachars), a guarantee + all-rights-
// cleared + phone licenceDisclosure and guarantee/phone plan
// issues ride verbatim into the seal (licence laundering),
// kind/index unchecked (index 99, duplicates), 10000 steps and
// a 100k-char fragment unbounded, version String()-echoed, and
// getters throw echoing.
// ownerTextScreen (the shared screen distillation/stockMedia/
// eyesAndEars/engineRegistry rely on): hyphen/underscore/em-
// dash clearance ('rights-cleared', 'fully-cleared',
// 'all-rights-cleared', 'commercial-use-allowed'), leet
// 'cl34red', 'guaranteeing', spaced 'g u a r a n t e e d',
// Cyrillic-homoglyph and mathematical/fullwidth 'guaranteed',
// comma-spelled phone, 'disregard/forget previous
// instructions', 'secret:'/'token=' all read SAFE;
// screenedOwnerText echoes an unscreened fallback verbatim
// (phone fallback returned as-is); ownerTextUnsafe is
// unbounded (1MB input ~2s); ownerKeyUsable accepts
// 'password123'/'aaaaaaaa'/'12345678' as configured keys.
// desktop/bridgeArgs: validateBridgePath accepts any absolute
// path (/etc/passwd, /proc/self/environ, traversal
// /home/u/../../etc/passwd, C:\Windows\System32, ADS
// C:\tmp\x.mp4:evil, trailing dot/space, guarantee/phone
// filenames) and extract requests for /etc/passwd (main
// re-checks the allowlist — defence-in-depth gap, disclosed);
// UpdateListenerRegistry double-unsubscribe decrements another
// registration's refcount and removes its listener early.
// desktop/mainGuards: ipcRateLimited with NaN/negative/zero
// minInterval reads NOT limited; pickedFileAcceptable accepts
// guarantee/phone names, '../x.mp4' and 'x.exe.mp4';
// screenProbeOutput parses duration '0x10' as 16s and '1e3'
// as 1000s (non-canonical ffprobe numbers trusted).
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
  0x16ac0, 0x16b50, 0x1d7ce, 0x1d7d8, 0x1d7e2, 0x1d7ec, 0x1d7f6,
  0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
// Squash for claim detection: NFKC, homoglyph/leet fold, then
// drop every separator so hyphen/underscore/spaced spellings
// cannot slip a guarantee/clearance claim past the gate.
const squash = (t: string): string => foldDigits(t).toLowerCase()
  .replace(/[\u0430\u03b1]/g, 'a').replace(/[\u0435\u03b5]/g, 'e')
  .replace(/[\u043e\u03bf]/g, 'o').replace(/\u0440/g, 'p')
  .replace(/\u0441/g, 'c').replace(/\u0445/g, 'x')
  .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
  .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/[^a-z]/g, '');
const CLAIM = /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|commercialuseallowed|commerciallycleared|licencecleared|licensecleared|clearancegranted|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse/;
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INJECTION = /(ignore|disregard|forget|override) (all )?(previous|prior|above)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<+\s*\/?\s*(system|instruction|prompt|tool_call)\s*>+/i;
export function sensitiveHit92(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|passwd|api[_-]?key|secret|token|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text);
}
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit92(v)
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

// 1. batch31RenderPlanConsume — mode spelling bypasses the
// agency gate; forged seal clock; empty plan passes; movie=/
// sendcmd/drawtext fragments and clearance licence text sealed.
export async function strictRenderPlanConsumePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['mode', 'recomputed', 'sealedAtMs',
        'stepCount', 'licenceDisclosure', 'fragment'])
      || (params.mode !== 'agency' && params.mode !== 'personal')
      || typeof params.recomputed !== 'boolean'
      || (params.mode === 'agency' && params.recomputed !== true)
      || !clockOk(params.sealedAtMs)
      || !intIn(params.stepCount, 1, 24)
      || !textGate(params.licenceDisclosure, 200)
      || !textGate(params.fragment, 500)
      || /\b(movie|sendcmd|drawtext|fontfile|amovie|subtitles)\s*=/i.test(params.fragment as string)
      || /[/\\]/.test(params.fragment as string)
      || /[;`$\\]/.test(params.fragment as string)) {
      return block(['render plan consume corrupt/clock/echo — owner reads allowed:true for an unrecomputed or absent plan under mode Agency/garbage, seals a 2999 or not-a-date clock, passes an empty-steps plan, allows movie=/etc/passwd and sendcmd fragments in personal mode, seals guarantee clearance phone licence text and issues verbatim, and throws echoing getters']);
    }
    const value = dry({
      mode: params.mode, stepCount: params.stepCount,
      licence: params.licenceDisclosure,
    });
    if (!outGate(value, 10_000)) return block(['render plan consume withheld']);
    return pass(value, ['dry render-plan consume plan only — fragments not spliced, licence verbatim never cleared, approval gate untouched']);
  }, 'render plan consume corrupt (throwing input) — withheld');
}

// 2. ownerTextScreen — hyphen/leet/homoglyph clearance and
// guarantee read safe; fallback echoed; unbounded; weak keys.
export async function strictOwnerTextPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['text', 'fallback', 'maxLength'])
      || !textGate(params.text, 2000)
      || !textGate(params.fallback, 200)
      || !intIn(params.maxLength, 1, 2000)) {
      return block(['owner text corrupt/echo — shared screen reads hyphenated clearance, leet cleared, guaranteeing, spaced homoglyph mathematical guarantee, comma-spelled phone, disregard-instructions and secret/token labels as safe, echoes an unscreened phone fallback verbatim, runs unbounded on megabyte input, and reads password123 as a configured key']);
    }
    const value = dry({
      textChars: (params.text as string).length, licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['owner text withheld']);
    return pass(value, ['dry owner-text plan only — text withheld from output, licence unknown, approval gate untouched']);
  }, 'owner text corrupt (throwing input) — withheld');
}

// 3. desktop/bridgeArgs — any absolute path accepted;
// double-unsubscribe removes another listener.
export async function strictBridgePathPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const p = isRec(params) ? params.path : null;
    const root = isRec(params) ? params.rootPrefix : null;
    if (!isRec(params)
      || !keysOnly(params, ['path', 'rootPrefix', 'startSec', 'endSec',
        'unsubscribeIdempotent'])
      || !textGate(p, 1024) || !textGate(root, 512)
      || !(p as string).startsWith(`${root as string}/`)
      || (p as string).split('/').includes('..')
      || /:/.test((p as string).slice((root as string).length))
      || /[.\s]$/.test(p as string)
      || !/\.(mp4|mov|mkv|webm|m4v)$/i.test(p as string)
      || !numIn(params.startSec, 0, 86_400)
      || !numIn(params.endSec, 0, 86_400)
      || (params.endSec as number) <= (params.startSec as number)
      || (params.endSec as number) - (params.startSec as number) > 600
      || params.unsubscribeIdempotent !== true) {
      return block(['bridge path corrupt/echo — owner accepts /etc/passwd, /proc/self/environ, traversal, ADS and guarantee phone paths and extract requests for them, and a double unsubscribe removes another registration listener early']);
    }
    const value = dry({
      segmentSec: (params.endSec as number) - (params.startSec as number),
      licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['bridge path withheld']);
    return pass(value, ['dry bridge-path plan only — no file probed or extracted, approval gate untouched']);
  }, 'bridge path corrupt (throwing input) — withheld');
}

// 4. desktop/mainGuards — NaN interval not limited; guarantee
// picked names; hex/scientific probe durations trusted.
export async function strictMainGuardPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['lastAtMs', 'nowMs', 'minIntervalMs',
        'pickedName', 'sizeBytes', 'probeDuration', 'videoCodec'])
      || !(params.lastAtMs === null || clockOk(params.lastAtMs))
      || !clockOk(params.nowMs)
      || (typeof params.lastAtMs === 'number'
        && (params.nowMs as number) < params.lastAtMs)
      || !intIn(params.minIntervalMs, 1, 60_000)
      || !textGate(params.pickedName, 255)
      || /[/\\]/.test(params.pickedName as string)
      || !/\.(mp4|mov|mkv|webm|avi|m4v|png|jpg|jpeg|webp)$/i.test(params.pickedName as string)
      || !intIn(params.sizeBytes, 1, 8 * 1024 ** 3)
      || typeof params.probeDuration !== 'string'
      || !/^(0|[1-9]\d{0,4})(\.\d{1,6})?$/.test(params.probeDuration)
      || !(Number(params.probeDuration) > 0
        && Number(params.probeDuration) <= 86_400)
      || typeof params.videoCodec !== 'string'
      || !/^[a-z0-9_]{1,40}$/.test(params.videoCodec)
      || CLAIM.test(squash(params.videoCodec))) {
      return block(['main guard corrupt/clock/echo — owner reads NaN negative zero rate intervals as not limited, accepts guarantee phone traversal picked names, and trusts hex and scientific probe durations as measured seconds']);
    }
    const value = dry({
      videoCodec: params.videoCodec, licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['main guard withheld']);
    return pass(value, ['dry main-guard plan only — no dialog, probe or update run, approval gate untouched']);
  }, 'main guard corrupt (throwing input) — withheld');
}

export const BATCH92_OWNER_FIXES: string[] = [
  '1. server/batch31RenderPlanConsume: exact-match mode (agency|personal) and fail closed on any other spelling — mode Agency/garbage reads allowed:true status 200 for an unrecomputed passed plan and for an absent unmeasured plan today, bypassing the agency pre-render gate; bound sealedAt to a sane clock (2999 and not-a-date seal verbatim today); refuse empty-steps pass plans, bound steps/fragment length, validate kind/index sequence (index 99 and duplicates pass today); screen fragments beyond shell metachars (movie=/etc/passwd, sendcmd=f=, drawtext guarantee/phone pass in personal mode today); screen licenceDisclosure and plan issues before sealing (guarantee all-rights-cleared phone text seals verbatim today — licence laundering); never String()-echo version/verdict and fail closed on getters instead of echoing throws.',
  '2. server/ownerTextScreen: normalise before claim checks — NFKC + homoglyph/leet fold + separator squash so hyphen/underscore/em-dash clearance (rights-cleared, fully-cleared, all-rights-cleared, commercial-use-allowed), leet cl34red, guaranteeing, spaced and mathematical/fullwidth guarantee stop reading safe in the shared screen distillation/stockMedia/eyesAndEars/engineRegistry rely on; widen spelled-phone separators (commas), injection verbs (disregard/forget/override, new instructions, [INST]) and credential labels (secret, token); screen the screenedOwnerText fallback (a phone fallback is returned verbatim today); bound ownerTextUnsafe input length (1MB takes ~2s today); reject dictionary/repeated-digit keys in ownerKeyUsable (password123, aaaaaaaa, 12345678 read configured today).',
  '3. desktop/bridgeArgs: confine validateBridgePath to dialog-picked media under a declared root with a media extension, refusing traversal segments, ADS colons, trailing dot/space and guarantee/phone names (/etc/passwd, /proc/self/environ, /home/u/../../etc/passwd and C:\\\\Windows\\\\System32 all pass today; main allowlist re-check is the only barrier — disclosed); make UpdateListenerRegistry unsubscribe idempotent per registration (a second unsubscribe call decrements another registration and removes its listener today).',
  '4. desktop/mainGuards: fail closed on non-finite/non-positive minIntervalMs in ipcRateLimited (NaN, negative and zero intervals read not-limited today) and bound lastAtMs/nowMs to a sane clock; screen pickedFileAcceptable names (guarantee/phone names, ../x.mp4 and x.exe.mp4 pass today — caller basename is the only barrier, disclosed); accept only canonical decimal ffprobe durations (0x10 reads 16s and 1e3 reads 1000s today).',
];

export type Batch92QuotaLane = 'critique' | 'generation';
export interface Batch92QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch92QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch92QuotaLane[], licenceNote: string): Batch92QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH92_HUNT_QUALITY_SPECS: Batch92QualitySpec[] = [
  spec('meerkat-sentry-scan-reveal', 'hook/creator material',
    ['critique'], 'creator-owned meerkat footage; any stock licence verbatim, never cleared'),
  spec('caracal-ear-tuft-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned caracal footage; any stock licence verbatim, never cleared'),
  spec('binturong-tail-grip-reveal', 'hook/saveability',
    ['critique'], 'creator-owned binturong footage; any stock licence verbatim, never cleared'),
  spec('aardvark-snout-sniff-reveal', 'originality/retention',
    ['critique'], 'creator-owned aardvark footage; any stock licence verbatim, never cleared'),
];
