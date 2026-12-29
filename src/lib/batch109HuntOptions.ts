// Batch 109 hunt (part C) — fresh modules not hunted in
// batches 95-108 (checked hunt test imports; licenceRules/
// hookTournament/firstSecondStake/providerOutputRepair and
// the other recent hunts untouched; no src/lib batch109
// files existed at hunt start). Probes in-memory only, fake
// numbers/phones; no network/provider/real store/ledger/
// media, no binary exec. Guards only: owners NOT edited;
// BATCH109_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// unknown/verbatim never cleared, approval none_advisory_
// only. Options NAMES ONLY.
// Probed real defects (evidence in batch109Hunt.test.ts),
// screened set = secret_hunter2 / s3cret / tokenabc123 /
// secret+token label+code / guaranteeing / cl34red /
// disregard+forget+override injection / spelled phone /
// digit-script phone (Bengali):
// stanceRepair (WORST): all but guaranteeing/digit-script
// read stanceTextUnsafe false and buildStanceRepairPrompt
// quotes them verbatim to the provider (points, buyer
// detail, rejections); getter throws echoing. Honest
// notes: guaranteeing and digit-script phone ARE withheld.
// scriptCraft: repairSpokenLine returns all but digit-
// script as speakable text (secret/token/cl34red digits
// spelled into the line), auditSpokenLine reports no
// issues for guaranteeing/disregard/forget/override/
// spelled, repairScriptDry carries every screened string
// verbatim in topic/title/caption; planHookFormulas
// getter throws echoing. Honest note: digit-script phone
// IS withheld by repair/audit.
// scriptToVideo: all but disregard/forget read
// scriptTextBlocked false, planScriptToVideo carries them
// verbatim in the scene plan and assessBrollRelevance
// leaks their nouns as lineNouns; getter throws echoing.
// Honest notes: disregard/forget ARE blocked/withheld.
// fundamentalsJudge: the whole screened set scores as
// measured (captions 9-10) instead of unmeasured, gate
// reads it as real evidence; getter throws echoing.
// Honest note: no screened string is echoed in notes.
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
export function sensitiveHit109(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit109(v)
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

// 1. stanceRepair — screened points/detail/rejections
// quoted verbatim into the provider repair prompt.
export async function strictStanceRepairPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['originalLine', 'buyerDetail', 'previousRejection', 'surface', 'maxWords'])
      || !textGate(params.originalLine, 500)
      || !textGate(params.buyerDetail, 1000)
      || !textGate(params.previousRejection, 500)
      || (params.surface !== 'spoken' && params.surface !== 'caption')
      || !Number.isInteger(params.maxWords)
      || (params.maxWords as number) < 1
      || (params.maxWords as number) > 60) {
      return block(['stance repair corrupt/echo — owner quotes points, buyer detail or rejections carrying secret-label token-label leet-cleared disregard forget override injection or spelled-phone text verbatim into the provider repair prompt, and throws echoing on a throwing getter']);
    }
    const value = dry({ surface: params.surface, maxWords: params.maxWords, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['stance repair withheld']);
    return pass(value, ['dry stance-repair plan only — no prompt quoted, rewrite validated or provider called here, approval gate untouched']);
  }, 'stance repair corrupt (throwing input) — withheld');
}

// 2. scriptCraft — screened line repaired into speakable
// text / carried verbatim in the repaired draft.
export async function strictScriptCraftPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['spokenLine', 'topic', 'buyerDetail', 'beatCount'])
      || !textGate(params.spokenLine, 500)
      || !textGate(params.topic, 300)
      || !textGate(params.buyerDetail, 1000)
      || !Number.isInteger(params.beatCount)
      || (params.beatCount as number) < 1
      || (params.beatCount as number) > 100) {
      return block(['script craft corrupt/echo — owner repairs a spoken line carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text into speakable text, audits it with no issues and carries it verbatim in the repaired draft, and throws echoing on a throwing getter']);
    }
    const value = dry({ beatCount: params.beatCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['script craft withheld']);
    return pass(value, ['dry script-craft plan only — no line repaired, draft scored or hook framed here, approval gate untouched']);
  }, 'script craft corrupt (throwing input) — withheld');
}

// 3. scriptToVideo — screened beat text verbatim in the
// scene plan, nouns leaked by relevance assessment.
export async function strictScriptToVideoPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['spokenLine', 'visualDescription', 'buyerDetail', 'beatCount'])
      || !textGate(params.spokenLine, 500)
      || !textGate(params.visualDescription, 500)
      || !textGate(params.buyerDetail, 1000)
      || !numIn(params.beatCount, 1, 100)
      || !Number.isInteger(params.beatCount)) {
      return block(['script to video corrupt/echo — owner carries beat text with secret-label token-label guaranteeing leet-cleared override injection spelled-phone or digit-script-phone content verbatim into the scene plan and leaks its nouns from relevance assessment, and throws echoing on a throwing getter']);
    }
    const value = dry({ beatCount: params.beatCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['script to video withheld']);
    return pass(value, ['dry script-to-video plan only — no scene planned, relevance assessed or footage sourced here, licence unknown, approval gate untouched']);
  }, 'script to video corrupt (throwing input) — withheld');
}

// 4. fundamentalsJudge — screened scene text scores as
// measured evidence instead of unmeasured.
export async function strictFundamentalsJudgePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['title', 'captionText', 'voiceoverLine', 'visualDescription', 'sceneCount', 'durationSec'])
      || !textGate(params.title, 300)
      || !textGate(params.captionText, 500)
      || !textGate(params.voiceoverLine, 500)
      || !textGate(params.visualDescription, 500)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1
      || (params.sceneCount as number) > 60
      || !numIn(params.durationSec, 0.1, 60)) {
      return block(['fundamentals judge corrupt/echo — owner scores scenes carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled-phone or digit-script-phone text as measured captions/story evidence instead of unmeasured, and throws echoing on a throwing getter']);
    }
    const value = dry({ sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['fundamentals judge withheld']);
    return pass(value, ['dry fundamentals plan only — no dimension scored, gate passed or approval granted here, approval gate untouched']);
  }, 'fundamentals judge corrupt (throwing input) — withheld');
}

export const BATCH109_OWNER_FIXES: string[] = [
  '1. src/lib/stanceRepair: widen stanceTextUnsafe the owner-fold way (secret/token labels incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123 without needing a colon or equals sign, leet clearance such as cl34red, disregard/forget/override alongside ignore injection, spelled phone) so such points/keep-points/buyerDetail/rejections are withheld generic from buildStanceRepairPrompt and never quoted verbatim to a provider; snapshot params getter-safely so a throwing getter fails closed generic, never echoing.',
  '2. src/lib/scriptCraft: widen the spoken-line/draft unsafe belt the same way (secret/token labels incl. squashed/leet, guaranteeing and other guarantee inflections, leet clearance such as cl34red, disregard/forget/override alongside ignore, spelled phone) so repairSpokenLine withholds such lines instead of spelling their digits into speakable text, auditSpokenLine fails them, and repairScriptDry withholds topic/title/caption/visual/proof text instead of carrying it verbatim; snapshot planHookFormulas/draft input getter-safely, never echoing.',
  '3. src/lib/scriptToVideo: widen scriptTextBlocked the same way (secret/token labels incl. squashed/leet, guaranteeing, leet clearance such as cl34red, override alongside ignore/disregard/forget, spelled phone, digit-script phone folded to ASCII) so such beat/candidate text is withheld from planScriptToVideo scenes and assessBrollRelevance returns licence_unknown with no lineNouns leaked; snapshot input/draft getter-safely, never echoing.',
  '4. src/lib/fundamentalsJudge: widen fundTextUnsafe the same way (secret/token labels incl. squashed/leet, guaranteeing, leet clearance such as cl34red, disregard/forget/override alongside ignore, spelled phone, digit-script phone folded to ASCII) so such title/scene text reads all-unmeasured with no measured captions/story score and the gate cannot treat it as evidence; snapshot input/scene getter-safely in scoreFundamentals, never echoing.',
];

export type Batch109QuotaLane = 'critique' | 'generation';
export interface Batch109QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch109QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch109QuotaLane[], licenceNote: string): Batch109QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH109_HUNT_QUALITY_SPECS: Batch109QualitySpec[] = [
  spec('oncilla-spot-flank-reveal', 'hook/creator material',
    ['critique'], 'creator-owned oncilla footage; any stock licence verbatim, never cleared'),
  spec('kodkod-forest-step-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned kodkod footage; any stock licence verbatim, never cleared'),
  spec('colocolo-grass-crouch-reveal', 'hook/saveability',
    ['critique'], 'creator-owned colocolo footage; any stock licence verbatim, never cleared'),
  spec('bay-cat-riverbank-step-reveal', 'originality/retention',
    ['critique'], 'creator-owned bay cat footage; any stock licence verbatim, never cleared'),
];
