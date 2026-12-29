// Batch 96 hunt — fresh modules not hunted in recent batches
// (checked IMPLEMENTATION_RAPID_LIST hunt sections + batch76-95
// hunt files: server/guidedTake, src/lib/googleChatAuth,
// src/lib/fullAuto and server/providerCapabilities appear in
// none of batch76-95 as hunted owners; guidedTake/fullAuto/
// providerCapabilities last touched by batch41-62 hardening,
// googleChatAuth batch53; personalMode/llmResilience/
// contentSniff/ffmpegFilters are batch95, untouched). Probes
// temp-dir/in-memory only, fake numbers/phones; no network/
// provider/real store/ledger/media, no binary exec. Guards
// only: owners NOT edited; BATCH96_OWNER_FIXES ranks source
// fixes worst-first. Dry, fail-closed, providerCalls 0,
// publishes false, licence verbatim, approval gate untouched.
// Options NAMES ONLY.
// Probed real defects (evidence in batch96Hunt.test.ts):
// guidedTake: containment is lexical only — a symlinked
// voice-takes/<runId> dir writes (then discard-deletes) the
// uploaded take OUTSIDE the creator dir, overwriting a sentinel
// at the predicted take path; unsupported-mime error echoes the
// caller mime verbatim (secret label + phone); throwing
// input/guidedTake getters throw echoing instead of refusing.
// googleChatAuth: validateChatMessageText passes secret/token
// labels, spelled phone, disregard-instructions, leet-cleared
// and guaranteeing text; sanitizeChatMessage echoes secret +
// phone text verbatim and accepts a year-2999 createTime;
// buildChatHeaders emits a CRLF-bearing token into the
// Authorization value and passes caller Cookie headers through;
// chatTokenFresh reads a year-2999 issued-at as fresh; sanitize
// getters throw echoing.
// fullAuto: fullAutoTextUnsafe misses secret/token labels,
// spelled phone, guaranteeing, leet-cleared and forget-
// instructions, so a forged directive carrying secret +
// guaranteeing text (plus the approval lines) yields an
// unblocked make-reel payload with that text as focusPrompt;
// payload getters throw echoing.
// providerCapabilities: capableProviders({}) returns the PAID
// meta-model-api seat despite paid seats being opt-in/never
// default, freeOnly returns the UNCONFIRMED cloudflare seat as
// capable, a symbol-keyed need returns every provider, and a
// throwing need getter throws echoing instead of returning [].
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
export function sensitiveHit96(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|passwd|api[_-]?key|secret|token|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text);
}
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit96(v)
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

// 1. guidedTake — symlinked take dir escapes creator dir;
// mime echoed verbatim; getters throw echoing.
const MIME_EXT: Record<string, string> = {
  'audio/webm': '.webm', 'audio/mp4': '.m4a', 'audio/m4a': '.m4a',
  'audio/x-m4a': '.m4a', 'audio/mpeg': '.mp3', 'audio/wav': '.wav',
  'audio/x-wav': '.wav', 'audio/ogg': '.ogg', 'audio/aac': '.aac',
};
const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;
export async function strictGuidedTakePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const ext = isRec(params) && typeof params.mimeType === 'string'
      ? MIME_EXT[params.mimeType] : undefined;
    if (!isRec(params)
      || !keysOnly(params, ['runId', 'workspaceId', 'mimeType', 'filename', 'byteCount', 'approvalStatus', 'scriptHashBound', 'realpathContainmentChecked', 'nowMs'])
      || typeof params.runId !== 'string' || !SAFE_SEGMENT.test(params.runId)
      || typeof params.workspaceId !== 'string' || !SAFE_SEGMENT.test(params.workspaceId)
      || !ext
      || typeof params.filename !== 'string'
      || !new RegExp(`^[A-Za-z0-9][A-Za-z0-9_-]{0,80}\\${ext}$`).test(params.filename)
      || !textGate(params.filename, 120)
      || !intIn(params.byteCount, 1, 10 * 1024 * 1024)
      || !['pending_creator_approval', 'approved_ready_to_post', 'rework_requested', 'rejected', 'rejected_by_creator', 'passed_no_reel', 'stopped_cost_limit'].includes(params.approvalStatus as string)
      || params.scriptHashBound !== true
      || params.realpathContainmentChecked !== true
      || !clockOk(params.nowMs)) {
      return block(['guided take corrupt/echo — owner containment is lexical only so a symlinked voice-takes run directory writes and discard-deletes the uploaded take outside the creator directory overwriting a file at the predicted take path, its unsupported-format error echoes the caller mime verbatim including secret-label and phone text, and throwing input or record getters throw echoing instead of refusing']);
    }
    const value = dry({ runId: params.runId, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['guided take withheld']);
    return pass(value, ['dry guided-take plan only — no take stored or aligned here, approval reset still owed on voice replacement, approval gate untouched']);
  }, 'guided take corrupt (throwing input) — withheld');
}

// 2. googleChatAuth — secret/spelled/disregard/leet/guaranteeing
// text validates and sanitizes through; CRLF token + Cookie
// header pass; year-2999 token reads fresh; getters throw.
export async function strictChatHandoverPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const headers = isRec(params) ? params.callerHeaderNames : null;
    if (!isRec(params)
      || !keysOnly(params, ['spaceName', 'messageText', 'createTimeMs', 'tokenIssuedAtMs', 'tokenExpiresInSec', 'nowMs', 'callerHeaderNames'])
      || typeof params.spaceName !== 'string'
      || !/^spaces\/[A-Za-z0-9_-]{1,128}$/.test(params.spaceName)
      || !textGate(params.messageText, 4000)
      || !clockOk(params.createTimeMs)
      || !clockOk(params.tokenIssuedAtMs)
      || !clockOk(params.nowMs)
      || !numIn(params.tokenExpiresInSec, 300, 3600)
      || (params.nowMs as number) < (params.tokenIssuedAtMs as number)
      || (params.nowMs as number) >= (params.tokenIssuedAtMs as number) + (params.tokenExpiresInSec as number) * 1000 - 60_000
      || !Array.isArray(headers) || headers.length > 4
      || !headers.every((h) => h === 'accept' || h === 'x-request-id')) {
      return block(['chat handover corrupt/echo — owner validates and sanitizes secret-label token-label spelled-phone disregard leet-cleared and guaranteeing message text through verbatim, accepts a year-2999 message create time, emits a CRLF-bearing token into the authorization header value and passes caller cookie headers through, reads a year-2999 token issue time as fresh, and throws echoing on sanitize getters']);
    }
    const value = dry({ spaceName: params.spaceName, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['chat handover withheld']);
    return pass(value, ['dry chat handover plan only — nothing sent here, manual confirmed handover still owed, approval gate untouched']);
  }, 'chat handover corrupt (throwing input) — withheld');
}

// 3. fullAuto — secret/guaranteeing directive yields unblocked
// make-reel payload carrying the text; getters throw echoing.
export async function strictFullAutoPayloadPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const directive = isRec(params) && typeof params.directive === 'string'
      ? params.directive : '';
    if (!isRec(params)
      || !keysOnly(params, ['mode', 'topic', 'niche', 'directive', 'pacingSecondsPerScene', 'draftOnly', 'humanApprovalRequired', 'autoPublish'])
      || !['trend-following', 'trendsetter-experiment'].includes(params.mode as string)
      || !textGate(params.topic, 300)
      || !textGate(params.niche, 120)
      || !textGate(params.directive, 8000)
      || !/human approval required/i.test(directive)
      || !/auto-publish off/i.test(directive)
      || !numIn(params.pacingSecondsPerScene, 1, 6)
      || params.draftOnly !== true
      || params.humanApprovalRequired !== true
      || params.autoPublish !== false) {
      return block(['full-auto payload corrupt/echo — owner text screen misses secret-label token-label spelled-phone guaranteeing leet-cleared and forget-instructions text so a forged directive carrying secret and guaranteeing text plus the approval lines yields an unblocked make-reel payload with that text as the focus prompt, and payload getters throw echoing instead of blocking']);
    }
    const value = dry({ mode: params.mode, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['full-auto payload withheld']);
    return pass(value, ['dry full-auto payload plan only — no reel job created here, draft only, approval gate untouched']);
  }, 'full-auto payload corrupt (throwing input) — withheld');
}

// 4. providerCapabilities — paid seat returned by default,
// unconfirmed seat returned as capable, symbol need returns
// all, throwing getter throws echoing.
const CONFIRMED_FREE = ['groq', 'gemini-flash-lite', 'openrouter-free'];
const VISION_CONFIRMED_FREE = ['gemini-flash-lite'];
export async function strictProviderRoutingPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const ids = isRec(params) ? params.selectedIds : null;
    if (!isRec(params)
      || !keysOnly(params, ['vision', 'freeOnly', 'paidOptIn', 'confirmedOnly', 'selectedIds'])
      || typeof params.vision !== 'boolean'
      || params.freeOnly !== true
      || params.paidOptIn !== false
      || params.confirmedOnly !== true
      || !Array.isArray(ids) || ids.length < 1 || ids.length > 3
      || new Set(ids).size !== ids.length
      || !ids.every((id) => typeof id === 'string' && CONFIRMED_FREE.includes(id))
      || (params.vision === true
        && !ids.every((id) => VISION_CONFIRMED_FREE.includes(id as string)))) {
      return block(['provider routing corrupt/echo — owner returns the paid seat for an empty need despite paid seats being opt-in and never selected by default, returns the unconfirmed seat as capable under free-only routing, returns every provider for a symbol-keyed need, and throws echoing on a throwing need getter instead of returning no providers']);
    }
    const value = dry({ selectedCount: ids.length, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['provider routing withheld']);
    return pass(value, ['dry provider routing plan only — no provider called here, quota untouched, approval gate untouched']);
  }, 'provider routing corrupt (throwing input) — withheld');
}

export const BATCH96_OWNER_FIXES: string[] = [
  '1. server/guidedTake: resolve realpaths before any write — create voice-takes/<runId> then fs.realpathSync it and require containment inside the realpathed creator dir (a symlinked run dir writes and discard-deletes outside the creator dir today, overwriting a file at the predicted take path); refuse symlinked take/aligned targets; stop echoing the caller mime in the unsupported-format error (secret-label/phone mime rides verbatim today); snapshot input/run/record getter-safely so throwing getters refuse generic instead of throwing echoing; bound input.now to a sane clock so takeId/uploadedAt cannot be minted in year 2999.',
  '2. src/lib/googleChatAuth: widen chatSensitiveHit/INJECTION_RE the owner-fold way (secret/token labels, spelled phone, all digit scripts, disregard/forget/override injection, leet/homoglyph cleared/guaranteeing) so validateChatMessageText/validateChatDisplayName withhold that text; screen sanitizeChatMessage text with the same screen instead of invisible-only (secret + phone echo verbatim today) and bound createTime to a sane clock (year 2999 accepted today); validate the token shape in buildChatHeaders (no whitespace/CRLF) and drop caller credential headers (cookie, x-goog-api-key, proxy-authorization) instead of passing them through; bound chatTokenFresh issued-at/now to sane clocks (year-2999 issue reads fresh today); make sanitize* getter-safe, degrading to null/[] withheld.',
  '3. src/lib/fullAuto: widen fullAutoTextUnsafe the same way (secret/token labels, spelled phone, digit scripts, guaranteeing and other guarantee inflections, leet/homoglyph clearance, forget/override injection) so a directive/topic/niche/powerhouse/intake text carrying secret or guaranteeing text blocks the make-reel payload instead of riding unblocked as focusPrompt/instructions/buyerDetail; snapshot concept/input getter-safely in fullAutoMakeReelPayload/chooseFullAutoConcept/attachFullAutoIntake so throwing getters yield the inert blocked payload or default concept, never throw echoing; bound powerhouse noveltyScore to a sane band.',
  '4. server/providerCapabilities: exclude paid seats unless the need explicitly opts in (capableProviders({}) returns the paid meta-model-api today despite the opt-in/never-default contract) and exclude confirmed:false seats from capable results or split them into a separate unconfirmed list (freeOnly returns the unconfirmed cloudflare seat as capable today); reject symbol-keyed and inherited-property needs (a symbol-keyed need returns every provider today); snapshot the need getter-safely so a throwing getter returns [] instead of throwing echoing.',
];

export type Batch96QuotaLane = 'critique' | 'generation';
export interface Batch96QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch96QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch96QuotaLane[], licenceNote: string): Batch96QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH96_HUNT_QUALITY_SPECS: Batch96QualitySpec[] = [
  spec('aye-aye-finger-tap-reveal', 'hook/creator material',
    ['critique'], 'creator-owned aye-aye footage; any stock licence verbatim, never cleared'),
  spec('manatee-whisker-brush-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned manatee footage; any stock licence verbatim, never cleared'),
  spec('pika-haystack-dash-reveal', 'hook/saveability',
    ['critique'], 'creator-owned pika footage; any stock licence verbatim, never cleared'),
  spec('dugong-tail-fluke-reveal', 'originality/retention',
    ['critique'], 'creator-owned dugong footage; any stock licence verbatim, never cleared'),
];
