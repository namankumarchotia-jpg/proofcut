// Batch 114 hunt (part 3) — modules not hunted recently
// (googleChatHelpers, distillation, engineRegistry,
// desktopBridge: none in batches 100-113 hunt owner lists;
// own older screens, not the belted captionRules/proofCard
// screen — voiceDelivery/videoLearning/humanVoice/
// reelFinishOptions were probed first and already withhold
// the whole set via captionRules, getter-echo only, so not
// hunted here). Probes in-memory only, fake numbers/phones;
// no network/provider/real store/ledger/media, no binary
// exec. Guards only: owners NOT edited;
// BATCH114_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// unknown/verbatim never cleared, approval none_advisory_
// only. Options NAMES ONLY. Benign bare secret/token noun
// prose ("secret ingredient", "queue token counter",
// "cleared the desk") and clean CC-BY 4.0 verbatim pass
// guards, never cleared. Probed real defects (evidence in
// batch114Hunt.test.ts), screened set = secret_hunter2 /
// s3cret / tokenabc123 / secret+token label+code /
// guaranteeing / cl34red / disregard+forget+override
// injection / spelled phone / digit-script phone (Bengali),
// plus forged 2999/pre-2020 clocks, unbounded inputs,
// throwing getters echoing:
// googleChatHelpers (WORST): safeText older copy misses
// the set, so formatReelHandoverForChat states all but the
// digit-script phone verbatim as handle/title/slot/audio/
// disclosure/caption in the chat handover and
// parseGoogleChatError echoes it as the provider message;
// a 2999 title/slot is stated (far-future check only reads
// 20xx years). Honest notes: digit-script phone withheld,
// getter run/body fail closed generic, captions bounded.
// distillation: distillationTextUnsafe misses most of the
// set, so sanitize/formatCitation/buildAggregatePromptBlock
// quote all but guaranteeing+digit-script phone verbatim
// into the prompt block and generateKnowledgeBookEntries
// mints entries carrying it; isValidAnalyzedAt accepts
// 2999 and 1999, so five forged-date styles aggregate
// n=5 and mint entries; a throwing aggregate getter throws
// echoing. Honest notes: guaranteeing and digit-script
// phone withheld, counts/lists bounded.
// engineRegistry: unsafeText older copy misses most of the
// set, so buildEngineRegistrySnapshot echoes all but
// disregard/forget (incl. digit-script phone — no digit
// fold) verbatim as the ffmpeg/curl versionOrDetail and
// mints status Connected; a throwing probe getter throws
// echoing. Honest notes: disregard/forget withheld,
// route getter fail-closed, filters bounded.
// desktopBridge: unsafeText is phone/email/plain
// guarantee-clearance only, so validators return all but
// the digit-script phone verbatim as validated file
// path/name, probe codec, encoder label/selected and
// update message; lastCheckedAt 1999/epoch-0 validates as
// an update fact. Honest notes: digit-script phone
// refused, ownData getter-safe, bounds enforced.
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
// Owner-fold claim set: plain "cleared" prose is not a claim;
// leet-obfuscated cleared (cl34red) is.
const CLAIM = /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|clearanceconfirmed|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse|ownallrights|allrightsowned/;
const LEET_CLEARED = /cl(?=[ae34]*[0-9@$])[ae34]{2}r[ae3]d/i;
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INJECTION = /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<+\s*\/?\s*(system|instruction|prompt|tool_call)\s*>+/i;
export function sensitiveHit114(text: string): boolean {
  const folded = foldDigits(text);
  const squashed = squash(text);
  // Secret/token label + code only (owner design): bare noun
  // prose passes; label punctuation, a following code word
  // carrying a digit, a concatenated code, an all-caps code
  // or a leet spelling only the squash can read all hit.
  const labelCode = (/secret|token/.test(squashed)
      && !/secret|token/.test(folded.toLowerCase()))
    || /\b(secret|token)\b[^a-z0-9]{0,3}[a-z]*\d/i.test(folded)
    || /\b(secret|token)[a-z]*\d/i.test(folded)
    || /\b(secret|token)\s+[A-Z][A-Z0-9]{2,}\b/.test(folded)
    || /\b(secret|token)\s*[/_-]|[/_-]\s*(secret|token)\b/i.test(folded)
    || /\b(secret|token|password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*\S+/i
      .test(folded);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || labelCode
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    || /\bbearer\s+[A-Za-z0-9._-]{8,}/i.test(folded)
    || /\bsk-[A-Za-z0-9]{8,}\b/.test(folded)
    || /password|apikey/.test(squashed);
}
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit114(v)
  && !CLAIM.test(squash(v)) && !LEET_CLEARED.test(v)
  && !INJECTION.test(v);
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
    && !LEET_CLEARED.test(text)
    && !/\b(NaN|Infinity)\b/.test(text);
};
const numIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const keysOnly = (p: Record<string, unknown>, allowed: string[]): boolean =>
  Reflect.ownKeys(p).every((k) => typeof k === 'string' && allowed.includes(k));
const dry = (extra: Record<string, unknown>): Record<string, unknown> => ({
  ...extra, providerCalls: 0, publishes: false,
  approvalGate: 'human_approval_required', approvalEffect: 'none_advisory_only',
});


// 1. googleChatHelpers — screened handover/error text
// stated verbatim for chat; 2999 title/slot stated.
const plausibleClock = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 40
  && Number.isFinite(Date.parse(v))
  && Date.parse(v) >= Date.UTC(2020, 0, 1)
  && Date.parse(v) <= Date.now() + 5 * 60_000;
const noFarYear = (v: unknown): boolean =>
  typeof v === 'string'
  && ![...v.matchAll(/\b(\d{4})\b/g)]
    .some((m) => Number(m[1]) > new Date().getFullYear() + 1);
export async function strictGoogleChatHandoverPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['handle', 'title', 'caption', 'suggestedSlot', 'captionCount'])
      || !textGate(params.handle, 80) || !noFarYear(params.handle)
      || !textGate(params.title, 200) || !noFarYear(params.title)
      || !textGate(params.caption, 2200) || !noFarYear(params.caption)
      || !plausibleClock(params.suggestedSlot)
      || !Number.isInteger(params.captionCount)
      || (params.captionCount as number) < 0
      || (params.captionCount as number) > 20) {
      return block(['google chat handover corrupt/echo — owner safeText older copy states handle/title/slot/audio/disclosure/caption text carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone content verbatim in the chat handover, echoes it as the provider error message, and states a 2999 title/slot as a real slot']);
    }
    const value = dry({ captionCount: params.captionCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['google chat handover withheld']);
    return pass(value, ['dry google-chat handover plan only — no handover formatted, error parsed or message sent here, approval gate untouched']);
  }, 'google chat handover corrupt (throwing input) — withheld');
}

// 2. distillation — screened source/category/model/pattern
// quoted into prompt block + Knowledge Book entries minted;
// forged analyzedAt aggregates.
export async function strictDistillationPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['source', 'category', 'model', 'videoCount', 'analyzedAt'])
      || !textGate(params.source, 80)
      || !textGate(params.category, 80)
      || !textGate(params.model, 80)
      || !Number.isInteger(params.videoCount)
      || (params.videoCount as number) < 0
      || (params.videoCount as number) > 1000
      || !plausibleClock(params.analyzedAt)) {
      return block(['distillation corrupt/echo — owner distillationTextUnsafe older copy quotes source/category/model/pattern text carrying secret-label token-label leet-cleared disregard forget override injection or spelled-phone content verbatim into citations, the aggregate prompt block and minted Knowledge Book entries, accepts 2999/pre-2020 analyzedAt as analysed, and throws echoing on a throwing getter']);
    }
    const value = dry({ videoCount: params.videoCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['distillation withheld']);
    return pass(value, ['dry distillation plan only — no style aggregated, entry minted or prompt block built here, approval gate untouched']);
  }, 'distillation corrupt (throwing input) — withheld');
}

// 3. engineRegistry — screened version echoed verbatim
// minting Connected.
export async function strictEngineRegistryPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['ffmpegVersion', 'curlVersion', 'filterCount'])
      || !textGate(params.ffmpegVersion, 200)
      || !textGate(params.curlVersion, 200)
      || !Number.isInteger(params.filterCount)
      || (params.filterCount as number) < 0
      || (params.filterCount as number) > 100) {
      return block(['engine registry corrupt/echo — owner unsafeText older copy echoes ffmpeg/curl version text carrying secret-label token-label guaranteeing leet-cleared override injection spelled-phone or digit-script-phone content verbatim as versionOrDetail and mints Connected, and throws echoing on a throwing probe getter']);
    }
    const value = dry({ filterCount: params.filterCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['engine registry withheld']);
    return pass(value, ['dry engine-registry plan only — no engine probed, connected or routed here, approval gate untouched']);
  }, 'engine registry corrupt (throwing input) — withheld');
}

// 4. desktopBridge — screened label/path/codec/message
// returned as validated; pre-2020 lastCheckedAt validates.
export async function strictDesktopBridgePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['fileName', 'codec', 'label', 'sizeBytes', 'lastCheckedAtMs'])
      || !textGate(params.fileName, 255)
      || !textGate(params.codec, 40)
      || !textGate(params.label, 200)
      || !Number.isInteger(params.sizeBytes)
      || (params.sizeBytes as number) < 0
      || (params.sizeBytes as number) > 2 * 1024 ** 4
      || !Number.isInteger(params.lastCheckedAtMs)
      || (params.lastCheckedAtMs as number) < Date.UTC(2020, 0, 1)
      || (params.lastCheckedAtMs as number) > Date.now() + 5 * 60_000) {
      return block(['desktop bridge corrupt/echo — owner unsafeText phone/email/plain-claim copy returns file path/name, probe codec, encoder label/selected and update message text carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone content verbatim as validated, and validates a pre-2020 lastCheckedAt as an update fact']);
    }
    const value = dry({ sizeBytes: params.sizeBytes, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['desktop bridge withheld']);
    return pass(value, ['dry desktop-bridge plan only — no bridge value validated, file probed or update stated here, approval gate untouched']);
  }, 'desktop bridge corrupt (throwing input) — withheld');
}

export const BATCH114_OWNER_FIXES: string[] = [
  '1. src/lib/googleChatHelpers: belt safeText/sensitiveHit with the ownerTextFold/proofCard screen (secret/token label+code incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123, guaranteeing and other guarantee inflections, leet clearance such as cl34red, disregard/forget/override injection, spelled phone; digit-script phone already folded) so such handle/title/slot/audio/disclosure/caption text withholds generic in formatReelHandoverForChat and parseGoogleChatError echoes only the generic HTTP error, never the provider message verbatim; widen hasFarFutureYear beyond 20xx so a 2999 (or pre-2020) title/slot reads withheld/unmeasured, never a stated slot. Bare secret/token noun prose stays stateable; keep the getter fail-closed handover.',
  '2. src/lib/distillation: belt distillationTextUnsafe with the same screen (secret/token label+code incl. squashed/leet, leet clearance such as cl34red, disregard/forget/override injection, spelled phone; guaranteeing and digit-script phone already withheld) so such source/category/model/pattern text is withheld generic in sanitizeDistillationText, formatCitation, buildAggregatePromptBlock and generateKnowledgeBookEntries instead of quoted into the prompt block and minted entries (slugifyLabel/profileFileNameFor must not slug it into a profile filename either); make isValidAnalyzedAt a plausible clock (2020 to now+skew) so 2999/pre-2020 styles are skipped in aggregateStyles and never mint a rule; snapshot aggregate/styles getter-safely so a throwing getter fails closed generic, never echoing.',
  '3. src/lib/engineRegistry: belt unsafeText with the same screen plus digit-script folding (secret/token label+code incl. squashed/leet, guaranteeing, cl34red, override alongside disregard/forget injection, spelled and digit-script phone) so such ffmpeg/curl version text is withheld generic in screenVersion/screenFilters, never echoed as versionOrDetail and never mints Connected in buildEngineRegistrySnapshot; snapshot probe input getter-safely so a throwing getter reads unmeasured generic, never echoing. Keep the route getter fail-closed and filter bounds.',
  '4. src/lib/desktopBridge: belt unsafeText with the same screen (secret/token label+code incl. squashed/leet, guaranteeing, cl34red, disregard/forget/override injection, spelled phone; digit-script phone already folded) so such file path/name, probe codec, encoder available/selected/label, extract and update message/platform text fails validation generic instead of returning verbatim as validated; require lastCheckedAt inside a plausible clock (2020 to now+skew) in validateDesktopUpdateState so a 1999/epoch-0 check is corrupt, not an update fact. Keep ownData getter-safety and existing bounds.',
];

export type Batch114QuotaLane = 'critique' | 'generation';
export interface Batch114QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch114QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch114QuotaLane[], licenceNote: string): Batch114QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH114_HUNT_QUALITY_SPECS: Batch114QualitySpec[] = [
  spec('zorilla-stripe-turn-reveal', 'hook/creator material',
    ['critique'], 'creator-owned zorilla footage; any stock licence verbatim, never cleared'),
  spec('grison-river-dash-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned grison footage; any stock licence verbatim, never cleared'),
  spec('tayra-canopy-bound-reveal', 'hook/saveability',
    ['critique'], 'creator-owned tayra footage; any stock licence verbatim, never cleared'),
  spec('olinguito-mist-peek-reveal', 'originality/retention',
    ['critique'], 'creator-owned olinguito footage; any stock licence verbatim, never cleared'),
];
