// Batch 108 hunt (part C) — fresh modules not hunted in
// batches 95-107 (checked hunt test imports; stockLicenceRecord/
// sceneCardPreview/lintInputs/knowledgeEvidence are parallel-
// worker fixes, untouched; no src/lib batch108 files existed
// at hunt start). Probes in-memory only, fake numbers/phones;
// no network/provider/real store/ledger/media, no binary exec.
// Guards only: owners NOT edited; BATCH108_OWNER_FIXES ranks
// source fixes worst-first. Dry, fail-closed, providerCalls
// 0, publishes false, licence unknown/verbatim never cleared,
// approval none_advisory_only. Options NAMES ONLY.
// Probed real defects (evidence in batch108Hunt.test.ts),
// screened set = secret_hunter2 / s3cret / tokenabc123 /
// secret+token label+code / guaranteeing / cl34red /
// disregard+forget+override injection / spelled phone /
// digit-script phone (Bengali):
// licenceRules (WORST): beside a CC-BY token, all but cl34red
// read commercialAllowed true and agency-usable with no prose
// restrictions and classify condition (attribution only) —
// secret/token labels, guaranteeing, disregard/forget/override
// injection and spelled/digit-script phone laundered by the
// permissive token. Honest notes: cl34red IS restrictive,
// bad text alone is never commercial, a throwing getter
// object reads false.
// hookTournament: all but digit-script phone score eligible
// and win the tournament verbatim, and hookTournamentPromptBlock
// quotes them verbatim as topic/buyerDetail; getter throws
// echoing. Honest note: digit-script phone IS withheld/
// ineligible.
// firstSecondStake: buildFirstSecondRepairPrompt quotes
// guaranteeing/cl34red/disregard/forget/override verbatim to
// the provider; audit and prompt getters throw echoing.
// Honest notes: secret/token/spelled/digit-script prompts ARE
// withheld, audit judged text is redacted and passed false.
// providerOutputRepair: secret/token label+code squashed/leet
// forms coerce verbatim and parse ok:true. Honest notes:
// guaranteeing/cl34red/disregard/forget/override/spelled/
// digit-script ARE withheld, throwing getter reads ''.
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
export function sensitiveHit108(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit108(v)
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

// 1. licenceRules — screened licence prose beside CC-BY reads
// commercial-allowed / agency-usable, condition only.
export async function strictLicenceRulesPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['licenceLabel', 'mode'])
      || !textGate(params.licenceLabel, 500)
      || (params.mode !== 'personal' && params.mode !== 'agency')) {
      return block(['licence rules corrupt/echo — owner reads a CC-BY label carrying secret-label token-label guaranteeing disregard forget override injection spelled-phone or digit-script-phone text as commercial-allowed and agency-usable with no restriction; licence stays unknown here, never cleared']);
    }
    const value = dry({ mode: params.mode, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['licence rules withheld']);
    return pass(value, ['dry licence-rules plan only — no licence classified, commercial use allowed or agency use granted here, approval gate untouched']);
  }, 'licence rules corrupt (throwing input) — withheld');
}

// 2. hookTournament — screened candidate eligible/winner
// verbatim, prompt block quotes it; getter throws echoing.
export async function strictHookTournamentPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hookText', 'spokenLine', 'visualDescription', 'topic', 'buyerDetail', 'candidateCount'])
      || !textGate(params.hookText, 300)
      || !textGate(params.spokenLine, 500)
      || !textGate(params.visualDescription, 500)
      || !textGate(params.topic, 300)
      || !textGate(params.buyerDetail, 1000)
      || !Number.isInteger(params.candidateCount)
      || (params.candidateCount as number) < 1
      || (params.candidateCount as number) > 20) {
      return block(['hook tournament corrupt/echo — owner scores a candidate carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text eligible and winning verbatim and quotes it in the tournament prompt, and throws echoing on a throwing candidate getter']);
    }
    const value = dry({ candidateCount: params.candidateCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['hook tournament withheld']);
    return pass(value, ['dry hook-tournament plan only — no candidate scored, winner picked or prompt quoted here, approval gate untouched']);
  }, 'hook tournament corrupt (throwing input) — withheld');
}

// 3. firstSecondStake — repair prompt quotes guaranteeing/
// cl34red/disregard/forget/override verbatim; getter echoes.
export async function strictFirstSecondStakePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hook', 'spokenLine', 'captionText', 'visualDescription', 'buyerDetail', 'maxSpokenWords'])
      || !textGate(params.hook, 300)
      || !textGate(params.spokenLine, 500)
      || !textGate(params.captionText, 300)
      || !textGate(params.visualDescription, 500)
      || !textGate(params.buyerDetail, 1000)
      || !Number.isInteger(params.maxSpokenWords)
      || (params.maxSpokenWords as number) < 1
      || (params.maxSpokenWords as number) > 60) {
      return block(['first-second stake corrupt/echo — owner quotes hook or buyer detail carrying guaranteeing leet-cleared disregard forget or override injection text verbatim into the provider repair prompt, and throws echoing on a throwing hook getter']);
    }
    const value = dry({ maxSpokenWords: params.maxSpokenWords, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['first-second stake withheld']);
    return pass(value, ['dry first-second plan only — no audit run, repair prompt quoted or provider called here, approval gate untouched']);
  }, 'first-second stake corrupt (throwing input) — withheld');
}

// 4. providerOutputRepair — secret/token label+code squashed/
// leet provider text coerced verbatim, JSON parse ok:true.
export async function strictProviderOutputRepairPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['providerText', 'sceneCount'])
      || !textGate(params.providerText, 2000)
      || !numIn(params.sceneCount, 1, 100)
      || !Number.isInteger(params.sceneCount)) {
      return block(['provider output repair corrupt/echo — owner coerces provider text carrying a secret or token label plus code in squashed or leet form verbatim and parses model JSON carrying it ok:true']);
    }
    const value = dry({ sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['provider output repair withheld']);
    return pass(value, ['dry provider-repair plan only — no provider text coerced, JSON parsed or draft repaired here, approval gate untouched']);
  }, 'provider output repair corrupt (throwing input) — withheld');
}

export const BATCH108_OWNER_FIXES: string[] = [
  '1. src/lib/licenceRules: screen the whole licence label the owner-fold way (secret/token labels incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123 without needing a colon or equals sign, guaranteeing and other guarantee inflections, disregard/forget/override alongside ignore injection, spelled phone, digit-script phone folded to ASCII) before any permissive-token read, so such prose beside CC-BY/CC0/Pixabay/Pexels reads restrictive/unknown with commercialAllowed and agency usability false, never laundered to condition-only by the token.',
  '2. src/lib/hookTournament: widen unsafeText/sensitiveHit the same way (secret/token labels incl. squashed/leet, guaranteeing, leet clearance such as cl34red, disregard/forget/override alongside ignore, spelled phone) so such candidate text/spoken/visual/topic/buyerDetail is ineligible and withheld from scoring, winner selection and hookTournamentPromptBlock; snapshot candidate/params getter-safely so a throwing getter fails closed generic, never echoing.',
  '3. src/lib/firstSecondStake: widen unsafePromptTextB71 the same way (guaranteeing and other guarantee inflections, leet clearance such as cl34red, disregard/forget/override alongside ignore) so such hook/scene/audit/buyerDetail text withholds the whole repair prompt and is never quoted verbatim to a provider; snapshot params/scene/audit getter-safely in auditFirstSecondStake and buildFirstSecondRepairPrompt so a throwing getter fails closed generic, never echoing.',
  '4. src/lib/providerOutputRepair: widen CREDENTIAL/sensitiveHit the same way (secret/token label plus code in squashed/leet forms such as secret_hunter2, s3cret hunter2, tokenabc123, secret hunter2 and token abc123 without needing a colon or equals sign) so such provider text coerces to empty and model JSON carrying it parses ok:false withheld whole, never echoed.',
];

export type Batch108QuotaLane = 'critique' | 'generation';
export interface Batch108QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch108QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch108QuotaLane[], licenceNote: string): Batch108QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH108_HUNT_QUALITY_SPECS: Batch108QualitySpec[] = [
  spec('tenrec-spine-bristle-reveal', 'hook/creator material',
    ['critique'], 'creator-owned tenrec footage; any stock licence verbatim, never cleared'),
  spec('desman-trunk-dip-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned desman footage; any stock licence verbatim, never cleared'),
  spec('hirola-horn-turn-reveal', 'hook/saveability',
    ['critique'], 'creator-owned hirola footage; any stock licence verbatim, never cleared'),
  spec('dibbler-tail-flick-reveal', 'originality/retention',
    ['critique'], 'creator-owned dibbler footage; any stock licence verbatim, never cleared'),
];
