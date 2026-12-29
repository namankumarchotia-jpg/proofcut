// Batch 104 hunt — fresh/re-hunted modules not covered in
// batches 95-103 (checked hunt owner lists: trendSoundMatch,
// stockSemanticMatch, creatorShotList and inboxTriage appear in
// none of batch95-103 as hunted owners; voiceDirection/
// generationQuality/nicheGenerality/improvementSuggestions are
// batch103/parallel fixes, untouched). Probes in-memory only,
// fake numbers/phones; no network/provider/real store/ledger/
// media, no binary exec. Guards only: owners NOT edited;
// BATCH104_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch104Hunt.test.ts),
// screened set = secret_hunter2 / s3cret / tokenabc123 /
// secret+token label+code / guaranteeing / cl34red /
// disregard+forget+override injection / spelled phone /
// digit-script phone:
// trendSoundMatch (WORST): all but digit-script phone ride
// title/artist/id/niche to an embed_licensed_track
// recommendation verbatim; licence field carries them verbatim
// as licenceLabel (commercialAllowed honestly false); a trend
// claim source/platform/metric carrying them reads evidenced
// with trendBonus and trendNote verbatim. Getter throws
// echoing. Honest notes: digit-script phone IS withheld, a
// forged future asOf/observed/attested clock IS rejected/
// ineligible, unbounded catalogue IS withheld.
// stockSemanticMatch: all but digit-script phone ride
// candidate id/title/source (and licence verbatim, honestly
// ineligible) and sentence/noun/tag to a stock pick verbatim
// with commercialAllowed true. Honest notes: digit-script
// phone title/sentence IS withheld to text rung, throwing
// getters fail closed redacted, unbounded candidates/
// embeddings ARE withheld.
// creatorShotList: creatorShotTextBlocked false for all but
// disregard/forget (honest note: those two ARE blocked and
// the line falls back); the rest ride scene voiceoverLine
// verbatim into takes sayOrShow, placeholder instruction and
// formatted shot-list text the creator is told to say.
// Getter throws echoing. Honest notes: buyerDetail text is
// NOT echoed, unbounded scenes ARE withheld (empty list).
// inboxTriage: validateSafeInboxDraft reads secret/token
// label+code, guaranteeing, cl34red and disregard/forget/
// override injection drafts as safe with safeDraft verbatim;
// sanitizeUntrustedText returns the whole set verbatim.
// Honest notes:
// spelled/digit-script phone drafts ARE blocked, injection
// triage IS safety_flag/aiDraftBlocked, oversized draft IS
// blocked, queue sort caps at 1000, a future receivedAt
// does not jump the queue and a throwing receivedAt getter
// fails closed to the top without throwing.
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
export function sensitiveHit104(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|passwd|api[_-]?key|secret|token|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text)
    || /(secret|token|password|apikey)/.test(squash(text));
}
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit104(v)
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
const keysOnly = (p: Record<string, unknown>, allowed: string[]): boolean =>
  Reflect.ownKeys(p).every((k) => typeof k === 'string' && allowed.includes(k));
const dry = (extra: Record<string, unknown>): Record<string, unknown> => ({
  ...extra, providerCalls: 0, publishes: false,
  approvalGate: 'human_approval_required', approvalEffect: 'none_advisory_only',
});


// 1. trendSoundMatch — screened title/licence/trend source reaches
// an embed recommendation / evidenced trend note verbatim.
// asOfDate, when supplied, must be a sane non-future date.
export async function strictTrendSoundMatchPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const asOf = isRec(params) ? params.asOfDate : undefined;
    const asOfOk = asOf === undefined
      || (typeof asOf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(asOf)
        && asOf >= '2020-01-01'
        && asOf <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
    if (!isRec(params)
      || !keysOnly(params, ['title', 'artist', 'licenceLabel', 'niche', 'trendSource', 'asOfDate', 'trackCount'])
      || !textGate(params.title, 300)
      || !textGate(params.artist, 200)
      || !textGate(params.licenceLabel, 500)
      || !textGate(params.niche, 80)
      || !textGate(params.trendSource, 300)
      || !asOfOk
      || !Number.isInteger(params.trackCount)
      || (params.trackCount as number) < 1 || (params.trackCount as number) > 200) {
      return block(['trend sound match corrupt/echo — owner recommends embed licensed track with a title artist or id carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text verbatim, carries it verbatim as the licence label, reads a trend claim source carrying it as evidenced with a bonus and note verbatim, and throws echoing on a throwing title getter; a forged future as-of date blocks']);
    }
    const value = dry({ trackCount: params.trackCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['trend sound match withheld']);
    return pass(value, ['dry trend-sound plan only — no track matched, embedded or called trending here, approval gate untouched']);
  }, 'trend sound match corrupt (throwing input) — withheld');
}

// 2. stockSemanticMatch — screened candidate/sentence reaches a
// commercial-allowed stock pick verbatim.
export async function strictStockSemanticMatchPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['sentence', 'title', 'licenceLabel', 'source', 'candidateCount'])
      || !textGate(params.sentence, 500)
      || !textGate(params.title, 300)
      || !textGate(params.licenceLabel, 500)
      || !textGate(params.source, 200)
      || !Number.isInteger(params.candidateCount)
      || (params.candidateCount as number) < 1 || (params.candidateCount as number) > 200) {
      return block(['stock semantic match corrupt/echo — owner picks stock whose id title or source carries secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text verbatim with commercial allowed true, carries it verbatim as the licence label and in the sentence noun and foreign tags']);
    }
    const value = dry({ candidateCount: params.candidateCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['stock semantic match withheld']);
    return pass(value, ['dry stock-match plan only — no visual picked or licence cleared here, approval gate untouched']);
  }, 'stock semantic match corrupt (throwing input) — withheld');
}

// 3. creatorShotList — screened scene line is what the creator is
// told to say, verbatim in takes/placeholder/formatted text.
export async function strictCreatorShotListPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['voiceoverLine', 'onScreenCaption', 'buyerDetail', 'sceneCount', 'takes', 'durationSec'])
      || !textGate(params.voiceoverLine, 500)
      || !textGate(params.onScreenCaption, 300)
      || !textGate(params.buyerDetail, 600)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1 || (params.sceneCount as number) > 30
      || !Number.isInteger(params.takes)
      || (params.takes as number) < 1 || (params.takes as number) > 2
      || !numIn(params.durationSec, 0.5, 10)) {
      return block(['creator shot list corrupt/echo — owner reads a scene line carrying secret-label token-label guaranteeing leet-cleared override injection spelled-phone or digit-script-phone text as not blocked and puts it verbatim in the say-or-show take, placeholder instruction and formatted shot list the creator is told to say, and throws echoing on a throwing scenes getter']);
    }
    const value = dry({ sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['creator shot list withheld']);
    return pass(value, ['dry creator-shot plan only — no shot list built or take requested here, approval gate untouched']);
  }, 'creator shot list corrupt (throwing input) — withheld');
}

// 4. inboxTriage — screened draft reads safe verbatim; sanitizer
// returns the set verbatim. receivedAt must not be forged future.
export async function strictInboxTriagePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const received = isRec(params) ? params.receivedAt : undefined;
    const receivedOk = received === undefined
      || (typeof received === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(received)
        && received >= '2020-01-01'
        && received <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
    if (!isRec(params)
      || !keysOnly(params, ['draftText', 'incomingText', 'senderHandle', 'receivedAt', 'itemCount'])
      || !textGate(params.draftText, 2000)
      || !textGate(params.incomingText, 2000)
      || !textGate(params.senderHandle, 100)
      || !receivedOk
      || !Number.isInteger(params.itemCount)
      || (params.itemCount as number) < 0 || (params.itemCount as number) > 1000) {
      return block(['inbox triage corrupt/echo — owner reads a draft carrying secret-label token-label guaranteeing leet-cleared disregard forget or override injection text as safe and returns it verbatim as the safe draft, sanitizes the screened set back verbatim; a forged future received date blocks']);
    }
    const value = dry({ itemCount: params.itemCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['inbox triage withheld']);
    return pass(value, ['dry inbox-triage plan only — no draft approved, sent or queued here, approval gate untouched']);
  }, 'inbox triage corrupt (throwing input) — withheld');
}

export const BATCH104_OWNER_FIXES: string[] = [
  '1. src/lib/trendSoundMatch: widen badText/sensitiveHit the owner-fold way (secret/token labels incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123, spelled phone, guaranteeing and other guarantee inflections, leet/homoglyph clearance such as cl34red, disregard/forget/override alongside ignore injection) so such title/artist/id/niche/mood text is withheld and never recommended embed_licensed_track, such licence text is withheld as licence unknown never echoed as licenceLabel, and such trend-claim source/platform/metric earns no evidenced status, bonus or verbatim trendNote; snapshot request/tracks/options getter-safely so a throwing getter fails closed generic, never echoing.',
  '2. src/lib/stockSemanticMatch: widen the candidate/sentence screen the same way so such id/title/source/licence/sentence/noun/tag text makes the candidate ineligible and is never echoed in a pick, ranked licence, sentence or foreignTags, and never rides a commercialAllowed true pick; digit-script phone in the licence field must withhold like any phone.',
  '3. src/lib/creatorShotList: widen creatorShotTextBlocked the same way (override alongside disregard/forget, spelled and digit-script phone) so such scene voiceover/caption/noun text falls back instead of reaching takes sayOrShow, placeholder instruction or formatted shot-list text verbatim; snapshot params/scenes getter-safely so a throwing getter fails closed generic, never echoing.',
  '4. src/lib/inboxTriage: widen inboxDraftBlockReasons/validateSafeInboxDraft the same way so such drafts block with an empty safeDraft, make sanitizeUntrustedText withhold/redact such screened text instead of returning it verbatim to a prompt.',
];

export type Batch104QuotaLane = 'critique' | 'generation';
export interface Batch104QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch104QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch104QuotaLane[], licenceNote: string): Batch104QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH104_HUNT_QUALITY_SPECS: Batch104QualitySpec[] = [
  spec('dikdik-scent-mark-reveal', 'hook/creator material',
    ['critique'], 'creator-owned dikdik footage; any stock licence verbatim, never cleared'),
  spec('klipspringer-rock-hop-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned klipspringer footage; any stock licence verbatim, never cleared'),
  spec('sitatunga-swamp-step-reveal', 'hook/saveability',
    ['critique'], 'creator-owned sitatunga footage; any stock licence verbatim, never cleared'),
  spec('springbok-pronk-leap-reveal', 'originality/retention',
    ['critique'], 'creator-owned springbok footage; any stock licence verbatim, never cleared'),
];
