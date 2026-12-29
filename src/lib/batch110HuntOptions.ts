// Batch 110 hunt (part C) — fresh modules not hunted in
// batches 95-109 (checked hunt test imports; stanceRepair/
// scriptCraft/scriptToVideo/fundamentalsJudge and the other
// recent hunts untouched; brainRules last hunted ~batch68,
// critiqueRules ~batch59, referenceReel ~batch58/59,
// approvalIntegrity ~batch90; no src/lib batch110 files
// existed at hunt start). Probes in-memory only, fake
// numbers/phones; no network/provider/real store/ledger/
// media, no binary exec. Guards only: owners NOT edited;
// BATCH110_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// unknown/verbatim never cleared, approval none_advisory_
// only. Options NAMES ONLY. Benign bare secret/token noun
// prose ("secret ingredient", "queue token counter",
// "cleared the desk") passes guards, matching owner design.
// Probed real defects (evidence in batch110Hunt.test.ts),
// screened set = secret_hunter2 / s3cret / tokenabc123 /
// secret+token label+code / guaranteeing / cl34red /
// disregard+forget+override injection / spelled phone /
// digit-script phone (Bengali):
// brainRules (WORST): all but disregard/forget read
// brainTextBlocked false, steer selectBrainPlan unflagged
// (referenceFormat forces format_remix) and a forged plan
// carrying them in hookFamily/cta/structure/hookTriggers/
// textAnimation.reason is quoted verbatim by
// brainPromptBlock to the provider; 5000 forged triggers
// inflate the prompt unbounded; getter throws echoing.
// Honest notes: disregard/forget ARE blocked/flagged,
// overlong topic IS flagged/withheld.
// approvalIntegrity: agencyDecisionGate joins the whole
// screened set verbatim from linkedReel.blockingIssues
// into its approval error; auditFingerprintSafety echoes
// identifier-form screened keys in unsafePaths (incl.
// spelled-phone underscore key); content getter throws
// echoing. Honest notes: guaranteeing key IS withheld,
// digit-script key IS withheld, forged 2020/2999 clocks
// ARE blocked (future attestation / expired).
// critiqueRules: shouldPassToday returns passToday true
// on council argument/keyRisk carrying the whole screened
// set (echo withheld, honest note), incl. a 5000-char
// argument; evaluate/tech/unavailable getters throw
// echoing. Honest notes: evaluateStrangerCritique FAILs,
// buildTechnicalChecks fails and unavailableCritique
// withholds the whole set, no echo anywhere there.
// referenceReel: auditRecreation echoes the whole set
// verbatim from a forged plan topic/buyerFiguresUsed/
// placeholderInstruction and only warns; cl34red buyer
// detail mints figure 34 into a proof caption, plan ok;
// extract/plan getters throw echoing. Honest notes:
// extract/plan main fields withhold the set, commercial
// stays false, licenceCapsCommercial caps CC-BY+set.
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
export function sensitiveHit110(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit110(v)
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

// 1. brainRules — screened topic/reference steers the plan
// unflagged; forged plan fields quoted to the provider.
export async function strictBrainRulesPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['topic', 'niche', 'goal', 'referenceFormat', 'captionMode'])
      || !textGate(params.topic, 500)
      || !textGate(params.niche, 80)
      || !textGate(params.goal, 200)
      || !textGate(params.referenceFormat, 500)
      || (params.captionMode !== 'english'
        && params.captionMode !== 'devanagari_hindi'
        && params.captionMode !== 'roman_hinglish')) {
      return block(['brain rules corrupt/echo — owner lets topic/niche/goal/reference text carrying secret-label token-label guaranteeing leet-cleared override injection spelled-phone or digit-script-phone content steer the brain plan unflagged and quotes forged plan fields verbatim into the provider prompt, and throws echoing on a throwing getter']);
    }
    const value = dry({ captionMode: params.captionMode, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['brain rules withheld']);
    return pass(value, ['dry brain-rules plan only — no plan selected, prompt quoted or provider called here, approval gate untouched']);
  }, 'brain rules corrupt (throwing input) — withheld');
}

// 2. approvalIntegrity — screened blocking issues echoed
// in the agency approval error; screened keys in audit paths.
export async function strictApprovalIntegrityPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['contentKey', 'blockingIssue', 'actor', 'action'])
      || !textGate(params.contentKey, 200)
      || !textGate(params.blockingIssue, 500)
      || (params.actor !== 'internal' && params.actor !== 'client')
      || (params.action !== 'approve' && params.action !== 'rework'
        && params.action !== 'reject')) {
      return block(['approval integrity corrupt/echo — owner joins blocking issues carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled-phone or digit-script-phone text verbatim into the agency approval error and echoes screened content keys in fingerprint audit paths, and throws echoing on a throwing getter']);
    }
    const value = dry({ actor: params.actor, action: params.action, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['approval integrity withheld']);
    return pass(value, ['dry approval-integrity plan only — no fingerprint bound, decision taken or approval granted here, approval gate untouched']);
  }, 'approval integrity corrupt (throwing input) — withheld');
}

// 3. critiqueRules — screened council argument/keyRisk
// still decides pass-today.
export async function strictCritiqueRulesPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['councilArgument', 'councilKeyRisk', 'reviewSummary', 'overallScore'])
      || !textGate(params.councilArgument, 2000)
      || !textGate(params.councilKeyRisk, 2000)
      || !textGate(params.reviewSummary, 2000)
      || !numIn(params.overallScore, 1, 10)) {
      return block(['critique rules corrupt/echo — owner lets council argument/keyRisk carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled-phone or digit-script-phone text decide pass-today, and throws echoing on a throwing getter']);
    }
    const value = dry({ overallScore: params.overallScore, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['critique rules withheld']);
    return pass(value, ['dry critique-rules plan only — no council decided, critique scored or approval granted here, approval gate untouched']);
  }, 'critique rules corrupt (throwing input) — withheld');
}

// 4. referenceReel — forged plan text echoed by the
// recreation audit; leet-clearance detail mints a figure.
export async function strictReferenceReelPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['buyerTopic', 'buyerDetail', 'footageLicence', 'sceneCount'])
      || !textGate(params.buyerTopic, 300)
      || !textGate(params.buyerDetail, 1000)
      || !textGate(params.footageLicence, 200)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1
      || (params.sceneCount as number) > 200) {
      return block(['reference reel corrupt/echo — owner echoes forged plan topic/figures/placeholder text carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled-phone or digit-script-phone content from the recreation audit and mints figures from leet-clearance buyer detail, and throws echoing on a throwing getter']);
    }
    const value = dry({ sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['reference reel withheld']);
    return pass(value, ['dry reference-reel plan only — no structure extracted, recreation planned or licence cleared here, licence unknown, approval gate untouched']);
  }, 'reference reel corrupt (throwing input) — withheld');
}

export const BATCH110_OWNER_FIXES: string[] = [
  '1. src/lib/brainRules: widen brainTextBlocked the owner-fold way (secret/token labels incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123 without needing a colon or equals sign, guaranteeing and other guarantee inflections, leet clearance such as cl34red, override alongside ignore/disregard/forget injection, spelled phone, digit-script phone folded to ASCII) so such topic/niche/goal/referenceFormat text is flagged and withheld from selectBrainPlan and forged hookFamily/cta/structure/hookTriggers/textAnimation.reason fields are withheld generic from brainPromptBlock instead of quoted verbatim to a provider; bound hookTriggers length and snapshot input/plan getter-safely so a throwing getter fails closed generic, never echoing. Bare secret/token noun prose stays ordinary prose.',
  '2. src/lib/approvalIntegrity: widen keyTainted the same way (secret/token labels incl. squashed/leet, leet clearance such as cl34red, disregard/forget/override alongside ignore, spelled phone in underscore-joined identifier keys) so auditFingerprintSafety/redactAuditPath withhold such keys generic instead of echoing them in unsafePaths, and withhold screened linkedReel.blockingIssues generic in agencyDecisionGate instead of joining them verbatim into the approval error; snapshot approvable content getter-safely in the content builders, never echoing.',
  '3. src/lib/critiqueRules: screen council argument/keyRisk with the existing critiqueTextHasSensitive belt in shouldPassToday (bounded length included) so a council carrying secret/token label+code, guaranteeing, cl34red, disregard/forget/override injection or spelled/digit-script phone text cannot decide pass-today — no pass decision on claim/injection arguments, echo already withheld; snapshot critique/council/technical-check input getter-safely, never echoing.',
  '4. src/lib/referenceReel: withhold screened forged-plan topic/buyerFiguresUsed/placeholderInstruction generic in auditRecreation transformation credit and placeholder flags (referenceUnsafeText belt, verdict never a clean warn on claim/injection plan text) and screen buyer detail with the same belt before buyerFigureTokens so leet-clearance detail such as cl34red mints no figure into a proof caption; snapshot extract/plan/audit input getter-safely, never echoing. Clean licence labels stay verbatim, never cleared.',
];

export type Batch110QuotaLane = 'critique' | 'generation';
export interface Batch110QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch110QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch110QuotaLane[], licenceNote: string): Batch110QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH110_HUNT_QUALITY_SPECS: Batch110QualitySpec[] = [
  spec('jaguarundi-riverbank-prowl-reveal', 'hook/creator material',
    ['critique'], 'creator-owned jaguarundi footage; any stock licence verbatim, never cleared'),
  spec('pampas-cat-grass-crouch-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned pampas cat footage; any stock licence verbatim, never cleared'),
  spec('geoffroy-cat-spot-flank-reveal', 'hook/saveability',
    ['critique'], 'creator-owned Geoffroy cat footage; any stock licence verbatim, never cleared'),
  spec('rusty-spotted-cat-leaf-step-reveal', 'originality/retention',
    ['critique'], 'creator-owned rusty-spotted cat footage; any stock licence verbatim, never cleared'),
];
