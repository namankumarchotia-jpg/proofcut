// Batch 103 hunt part C — modules not hunted in batches 95-102
// (checked IMPLEMENTATION_RAPID_LIST.md hunt sections: those cover
// personalMode..hookScore; voiceDirection last hunted ~batch54,
// generationQuality/nicheGenerality/improvementSuggestions are
// fresh angles here). Probes in-memory only, fake numbers/phones;
// no network/provider/real store/ledger/media, no binary exec.
// Guards only: owners NOT edited; BATCH103_OWNER_FIXES ranks
// source fixes worst-first. Dry, fail-closed, providerCalls 0,
// publishes false, licence verbatim, approval gate untouched.
// Options NAMES ONLY.
// Probed real defects (evidence in batch103Hunt.test.ts), screened
// set = secret_hunter2 / s3cret / tokenabc123 / secret+token
// label+code / guaranteeing / cl34red / disregard+forget+override
// injection / spelled phone / digit-script phone:
// voiceDirection (WORST): voiceTextBlocked false for all but
// disregard/forget (honest note: those two ARE blocked/withheld);
// buildVoiceDirection carries the rest verbatim in
// sourceLine/spokenLine/directedLine/directedText (digit-script
// phone in sourceLine, spoken blank) and in styleDirection via
// baseStyleDirection/topic/goal/niche/targetEmotion; getter throws
// echoing. Unbounded lines/line-length ARE withheld (honest note).
// generationQuality: spellOutDigitsInVoiceover returns the set
// verbatim (guaranteeing/injection/spelled even unrepaired:false),
// repairCaptionVoiceScenes ships it verbatim in voiceoverLine/
// onScreenCaption/visualDescription; digit-script phone IS
// withheld (honest note); scene getter throws echoing; unbounded
// scene list/text ARE withheld (honest note).
// nicheGenerality: nicheTextBlocked false for all but
// disregard/forget (honest note); detectNicheStake hasStake:true
// score 1 and planNicheProofCard mints proof_spec_ready whose
// sourceText carries the set verbatim incl. digit-script phone;
// resolveNicheId resolves 'finance <set>' to finance.
// improvementSuggestions: suggestionTextUnsafe false and
// isValidSuggestionId true for all but digit-script phone (honest
// note: that one IS unsafe/invalid); recordSuggestionDecision
// persists the set verbatim as an accepted id; a provider signal
// carrying it becomes a suggestion id/title/why verbatim; audit
// blocks [] for an upload draft carrying it; getter throws echoing.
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
export function sensitiveHit103(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit103(v)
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

// 1. voiceDirection — screened line/style reaches TTS-directed text.
export async function strictVoiceDirectionPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['line', 'baseStyleDirection', 'topic', 'lineCount'])
      || !textGate(params.line, 500)
      || !textGate(params.baseStyleDirection, 1000)
      || !textGate(params.topic, 200)
      || !Number.isInteger(params.lineCount)
      || (params.lineCount as number) < 1 || (params.lineCount as number) > 50) {
      return block(['voice direction corrupt/echo — owner reads a line or style field carrying secret-label token-label guaranteeing leet-cleared override injection spelled-phone or digit-script-phone text as not blocked, carries it verbatim in source spoken and directed lines and the style direction bound for TTS, and throws echoing on a throwing topic getter']);
    }
    const value = dry({ lineCount: params.lineCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['voice direction withheld']);
    return pass(value, ['dry voice-direction plan only — no directed text built or sent to TTS here, approval gate untouched']);
  }, 'voice direction corrupt (throwing input) — withheld');
}

// 2. generationQuality — screened scene text survives repair verbatim.
export async function strictGenerationQualityPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['voiceoverLine', 'onScreenCaption', 'visualDescription', 'sceneCount', 'durationSec'])
      || !textGate(params.voiceoverLine, 500)
      || !textGate(params.onScreenCaption, 500)
      || !textGate(params.visualDescription, 500)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1 || (params.sceneCount as number) > 30
      || !numIn(params.durationSec, 0.5, 60)) {
      return block(['generation quality corrupt/echo — owner returns a voiceover line carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text verbatim from digit spelling, ships it verbatim in repaired scene voice caption and visual fields, and throws echoing on a throwing scene getter']);
    }
    const value = dry({ sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['generation quality withheld']);
    return pass(value, ['dry generation-quality plan only — no scene repaired or shipped here, approval gate untouched']);
  }, 'generation quality corrupt (throwing input) — withheld');
}

// 3. nicheGenerality — screened detail mints proof_spec_ready.
// asOfDate, when supplied, must be a sane non-future date (no
// forged future clock riding a niche read).
export async function strictNicheGeneralityPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const asOf = isRec(params) ? params.asOfDate : undefined;
    const asOfOk = asOf === undefined
      || (typeof asOf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(asOf)
        && asOf >= '2020-01-01'
        && asOf <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
    if (!isRec(params)
      || !keysOnly(params, ['niche', 'buyerDetail', 'topic', 'asOfDate'])
      || !textGate(params.niche, 80)
      || !textGate(params.buyerDetail, 600)
      || !textGate(params.topic, 200)
      || !asOfOk) {
      return block(['niche generality corrupt/echo — owner reads buyer detail carrying secret-label token-label guaranteeing leet-cleared override injection spelled-phone or digit-script-phone text as not blocked, scores it as stake, mints a proof spec ready whose source text carries it verbatim, resolves a niche from it, and a forged future as-of date blocks']);
    }
    const value = dry({ licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['niche generality withheld']);
    return pass(value, ['dry niche-generality plan only — no stake read or proof spec minted here, approval gate untouched']);
  }, 'niche generality corrupt (throwing input) — withheld');
}

// 4. improvementSuggestions — screened text persists as accepted id
// and becomes a provider suggestion verbatim.
export async function strictImprovementSuggestionsPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['suggestionId', 'providerName', 'uploadTitle', 'runCount'])
      || !textGate(params.suggestionId, 300)
      || !textGate(params.providerName, 200)
      || !textGate(params.uploadTitle, 300)
      || !Number.isInteger(params.runCount)
      || (params.runCount as number) < 0 || (params.runCount as number) > 100) {
      return block(['improvement suggestions corrupt/echo — owner reads text carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text as not unsafe, accepts it as a valid suggestion id and persists it verbatim as an accepted decision, turns a provider signal carrying it into a suggestion id title and why verbatim, audits an upload draft carrying it with no blocks, and throws echoing on a throwing upload-drafts getter']);
    }
    const value = dry({ runCount: params.runCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['improvement suggestions withheld']);
    return pass(value, ['dry improvement-suggestions plan only — no suggestion built or decision persisted here, approval gate untouched']);
  }, 'improvement suggestions corrupt (throwing input) — withheld');
}

export const BATCH103_OWNER_FIXES: string[] = [
  '1. src/lib/voiceDirection: widen voiceTextBlocked the owner-fold way (secret/token labels incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123, spelled and digit-script phone, guaranteeing and other guarantee inflections, leet/homoglyph clearance such as cl34red, override alongside disregard/forget injection) so buildVoiceDirection withholds such lines whole and drops such baseStyleDirection/topic/goal/niche/targetEmotion instead of carrying them verbatim in sourceLine/spokenLine/directedLine/directedText/styleDirection bound for TTS; snapshot input getter-safely so a throwing getter fails closed generic, never echoing.',
  '2. src/lib/generationQuality: widen the scene-text screen behind spellOutDigitsInVoiceover/repairCaptionVoiceScenes the same way so such voiceover/caption/visual text is withheld whole (never returned verbatim, never unrepaired:false as if clean, never shipped in a repaired scene); snapshot scenes getter-safely so a throwing getter fails closed generic, never echoing.',
  '3. src/lib/nicheGenerality: widen nicheTextBlocked the same way so such buyer detail cannot bind as stake (detectNicheStake unmeasured), planNicheProofCard mints no proof_spec_ready and echoes no sourceText, and resolveNicheId returns null for a topic carrying it; digit-script phone must block like any phone.',
  '4. src/lib/improvementSuggestions: widen suggestionTextUnsafe the same way so isValidSuggestionId rejects such ids, recordSuggestionDecision never persists them, provider/upload signals carrying them audit as corrupt blocks instead of becoming suggestion id/title/why verbatim or passing with no blocks; snapshot input getter-safely so a throwing getter fails closed generic, never echoing.',
];

export type Batch103QuotaLane = 'critique' | 'generation';
export interface Batch103QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch103QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch103QuotaLane[], licenceNote: string): Batch103QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH103_HUNT_QUALITY_SPECS: Batch103QualitySpec[] = [
  spec('onager-ear-flick-reveal', 'hook/creator material',
    ['critique'], 'creator-owned onager footage; any stock licence verbatim, never cleared'),
  spec('pudu-forest-step-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned pudu footage; any stock licence verbatim, never cleared'),
  spec('serow-cliff-step-reveal', 'hook/saveability',
    ['critique'], 'creator-owned serow footage; any stock licence verbatim, never cleared'),
  spec('gerenuk-neck-stretch-reveal', 'originality/retention',
    ['critique'], 'creator-owned gerenuk footage; any stock licence verbatim, never cleared'),
];
