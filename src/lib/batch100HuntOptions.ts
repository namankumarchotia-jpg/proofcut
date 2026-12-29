// Batch 100 hunt part 3 — fresh modules not hunted recently
// (checked IMPLEMENTATION_RAPID_LIST hunt sections + batch76-99
// hunt owner lists: src/lib/hookGuard last hunted batch57,
// src/lib/scriptAuditGate batch60, src/lib/clipFinder batch66,
// src/lib/stakeIntake batch57/63; assBuilder/captionLint/
// screenplayParser/duckingEnvelope are batch99/parallel fixes,
// untouched). Probes in-memory only, fake numbers/phones; no
// network/provider/real store/ledger/media, no binary exec.
// Guards only: owners NOT edited; BATCH100_OWNER_FIXES ranks
// source fixes worst-first. Dry, fail-closed, providerCalls 0,
// publishes false, licence verbatim, approval gate untouched.
// Options NAMES ONLY.
// Probed real defects (evidence in batch100Hunt.test.ts):
// hookGuard: checkHookQuality clean ([]), repairHook returns the
// secret/token/guaranteeing/cl34red/disregard/forget/spelled
// hook verbatim as source 'provider', fallbackHookFromTopic
// names it, buildTopicPromptSection quotes disregard/forget
// injection into the provider prompt, extractTopicFromDirective
// returns it — unsafeHookText misses the whole set (digit-script
// phone IS caught, honest note).
// scriptAuditGate: auditScriptGate record.inputs niche/topic
// echo the set verbatim (persisted record) and no sensitive-
// specific block fires for secret/token/guaranteeing/cl34red/
// spelled (only generic payoff blocks; disregard/forget get a
// withheld reason yet still echo); hook/scenes getters throw
// echoing; 5000 scenes audited unbounded.
// stakeIntake: composeElicitedBuyerDetail ships the whole set
// as the composed buyer detail, assessStakeIntake
// sendableDetail carries secret/token/guaranteeing/cl34red/
// spelled (disregard/forget withheld there but detail echoes
// them), detail echoes a 250k-char input unbounded; topic
// getter throws echoing.
// clipFinder: clipSensitiveHit false, scoreHookText scores the
// set measured, findClips mints a pending-approval candidate
// carrying it verbatim, sentencesFromSegments retains it;
// segment/options getters throw echoing.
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
export function sensitiveHit100(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit100(v)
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
const saneStamp = (v: unknown): v is string => {
  if (typeof v !== 'string'
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v)) return false;
  const ms = Date.parse(v);
  return Number.isFinite(ms) && ms >= Date.UTC(2020, 0, 1)
    && ms <= Date.now() + 24 * 60 * 60 * 1000;
};


// 1. hookGuard — screened hook passes quality, ships as provider
// hook, names the fallback, quoted into the provider prompt.
export async function strictHookGuardPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hook', 'topic', 'buyerDetail', 'exemplar'])
      || !textGate(params.hook, 120)
      || !textGate(params.topic, 200)
      || !textGate(params.buyerDetail, 600)
      || (params.exemplar !== null && !textGate(params.exemplar, 200))) {
      return block(['hook guard corrupt/echo — owner reads a hook carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text as quality-clean, returns it verbatim as a provider hook, names the fallback hook from it, quotes disregard forget injection into the provider topic prompt section and extracts it as the directive topic unscreened']);
    }
    const value = dry({ licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['hook guard withheld']);
    return pass(value, ['dry hook-guard plan only — no hook repaired or prompt built here, approval gate untouched']);
  }, 'hook guard corrupt (throwing input) — withheld');
}

// 2. scriptAuditGate — agency gate passes + record echoes the
// set; getters throw echoing; scene count unbounded.
export async function strictScriptAuditPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hook', 'niche', 'topic', 'buyerDetail', 'sceneCount', 'mode'])
      || !textGate(params.hook, 200)
      || !textGate(params.niche, 120)
      || !textGate(params.topic, 200)
      || !textGate(params.buyerDetail, 600)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1 || (params.sceneCount as number) > 30
      || !['agency', 'personal'].includes(params.mode as string)) {
      return block(['script audit corrupt/echo — owner echoes niche and topic carrying secret-label token-label guaranteeing leet-cleared disregard forget injection or spelled-phone text verbatim into the persisted audit record with no sensitive-specific blocked reason for most of the set, throws echoing on throwing hook or scenes getters, and audits thousands of scenes unbounded']);
    }
    const value = dry({ mode: params.mode, sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['script audit withheld']);
    return pass(value, ['dry script-audit plan only — no gate verdict or record emitted here, approval gate untouched']);
  }, 'script audit corrupt (throwing input) — withheld');
}

// 3. stakeIntake — composed/sendable buyer detail ships the
// set; detail unbounded; getter throws echoing.
export async function strictStakeIntakePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['niche', 'topic', 'figureAnswer', 'buyerDetail'])
      || !textGate(params.niche, 60)
      || !textGate(params.topic, 200)
      || !textGate(params.figureAnswer, 600)
      || !textGate(params.buyerDetail, 600)) {
      return block(['stake intake corrupt/echo — owner composes a buyer detail carrying secret-label token-label guaranteeing leet-cleared disregard forget injection or spelled-phone text from the figure answer, marks most of the same text sendable in its assessment and echoes the rest in detail, echoes an unbounded quarter-million-character detail whole, and throws echoing on a throwing topic getter']);
    }
    const value = dry({ licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['stake intake withheld']);
    return pass(value, ['dry stake-intake plan only — no detail composed or sent here, approval gate untouched']);
  }, 'stake intake corrupt (throwing input) — withheld');
}

// 4. clipFinder — screened transcript scores measured and
// mints a pending-approval candidate carrying it verbatim.
export async function strictClipFinderPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['segmentText', 'segmentCount', 'minSec', 'maxSec', 'maxCandidates'])
      || !textGate(params.segmentText, 1000)
      || !Number.isInteger(params.segmentCount)
      || (params.segmentCount as number) < 1 || (params.segmentCount as number) > 5000
      || !numIn(params.minSec, 5, 179)
      || !numIn(params.maxSec, 6, 180)
      || (params.minSec as number) >= (params.maxSec as number)
      || !Number.isInteger(params.maxCandidates)
      || (params.maxCandidates as number) < 1 || (params.maxCandidates as number) > 20) {
      return block(['clip finder corrupt/echo — owner reads a transcript segment carrying secret-label token-label guaranteeing leet-cleared disregard forget injection or spelled-phone text as not sensitive, scores it measured, retains it in assembled sentences and mints a pending-approval clip candidate carrying it verbatim, and throws echoing on throwing segment-text or options getters']);
    }
    const value = dry({ segmentCount: params.segmentCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['clip finder withheld']);
    return pass(value, ['dry clip-finder plan only — no candidate minted here, approval gate untouched']);
  }, 'clip finder corrupt (throwing input) — withheld');
}

export const BATCH100_OWNER_FIXES: string[] = [
  '1. src/lib/hookGuard: widen unsafeHookText the owner-fold way (secret/token labels incl. squashed forms, spelled phone, guaranteeing and other guarantee inflections, leet/homoglyph clearance such as cl34red, disregard/forget/override injection) so checkHookQuality flags such a hook, repairHook never returns it as source provider or quotes it, fallbackHookFromTopic never names it, buildTopicPromptSection withholds it from the provider prompt instead of quoting injection as topic/exemplar, and extractTopicFromDirective/strip helpers return empty for it.',
  '2. src/lib/scriptAuditGate (+ proofCard hasUnsafeClaimText/redactUnsafeClaimText it reads): widen unsafeText the same way so a secret/guaranteeing/cl34red/disregard/spelled hook, niche, topic, buyer detail or scene blocks the agency gate with a generic sensitive reason and is withheld from record.inputs and every verdict/record string instead of agency-passing and persisting verbatim; snapshot input/scenes getter-safely so a throwing getter fails closed generic, never echoing; bound scene count (over-cap unmeasured, never audited unbounded).',
  '3. src/lib/stakeIntake: widen its hasUnsafeClaimText screen the same way in composeElicitedBuyerDetail/assessStakeIntake so a secret/guaranteeing/cl34red/disregard/spelled figure answer or buyer detail is omitted/withheld and never composed or marked sendableDetail; cap detail at STAKE_DETAIL_MAX_CHARS on every echo path instead of returning a quarter-million-character detail whole; snapshot input/answers getter-safely so a throwing getter withholds generic.',
  '4. src/lib/clipFinder: widen clipSensitiveHit/clipClaimHit the same way (secret/token labels, spelled phone, guaranteeing, leet clearance, disregard/forget/override injection) at segment, assembled-sentence, hook-score and completeness reads so such transcript text is refused before any candidate is built, scoreHookText returns unmeasured, and no pending-approval candidate carries it verbatim; snapshot segments/options getter-safely so a throwing getter fails closed generic, never echoing.',
];

export type Batch100QuotaLane = 'critique' | 'generation';
export interface Batch100QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch100QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch100QuotaLane[], licenceNote: string): Batch100QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH100_HUNT_QUALITY_SPECS: Batch100QualitySpec[] = [
  spec('axolotl-gill-fan-reveal', 'hook/creator material',
    ['critique'], 'creator-owned axolotl footage; any stock licence verbatim, never cleared'),
  spec('quetzal-tail-streamer-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned quetzal footage; any stock licence verbatim, never cleared'),
  spec('binturong-tail-curl-reveal', 'hook/saveability',
    ['critique'], 'creator-owned binturong footage; any stock licence verbatim, never cleared'),
  spec('kiwi-probe-peck-reveal', 'originality/retention',
    ['critique'], 'creator-owned kiwi footage; any stock licence verbatim, never cleared'),
];
