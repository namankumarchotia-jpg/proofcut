// Batch 102 hunt part 3 — fresh/re-hunted modules not covered in
// batch101 (checked batch76-101 hunt owner lists: src/lib/proofCard
// last hunted batch57, src/lib/originalityLint batch56,
// src/lib/captionRules batch56, src/lib/hookScore batch58;
// briefCrossCheck/captionGrammar/coherenceLint/
// knowledgeBookAggregation are batch101/parallel fixes, untouched).
// Probes in-memory only, fake numbers/phones; no network/provider/
// real store/ledger/media, no binary exec. Guards only: owners NOT
// edited; BATCH102_OWNER_FIXES ranks source fixes worst-first.
// Dry, fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch102Hunt.test.ts):
// proofCard: hasSensitiveIdentifier/hasGuaranteeClaim/
// hasInjectionText/hasClearanceClaim/hasUnsafeClaimText all false
// and both redactors echo secret/token/guaranteeing/cl34red/
// disregard/forget/override/spelled-phone text verbatim;
// planProofCard/decideProofCard mint a proof_card whose label and
// sourceText carry it (token code abc123 even becomes a displayed
// figure 123). Digit-script phone IS caught/redacted (honest
// note) yet a card still mints from the same detail.
// originalityLint: buyerDetailTainted false for the set;
// originalityPromptBlock/concreteSceneBlock quote it verbatim into
// the provider prompt (disregard/forget/override injection
// included), lintOriginality echoes it, buyerDetailUsed counts
// secret/token/cl34red codes as supplied numbers used.
// Digit-script phone IS tainted and withheld from prompts
// (honest note) but still echoes in the lint result; getter throws
// echoing.
// captionRules: captionHasSensitivePattern false, lintCreatorCaption
// passed:true, assessCaptionFragment complete, normalizeAndLintCaption
// lintPassed:true with text/id/label verbatim, guardCaptionRepair
// accepted:true for the set. Digit-script phone IS caught
// (honest note); repair getter throws echoing.
// hookScore: hookTextSensitive false, computeHookScore scores the
// set 6.9/10, truncateHookCaptionOverlay and thumbnail blueprint
// captionOverlay carry it verbatim. Digit-script phone IS caught
// (score 0, no blueprint, honest note); hook getter throws echoing.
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
export function sensitiveHit102(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit102(v)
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

// 1. proofCard — screened detail mints an on-screen proof card,
// label/sourceText verbatim, token code becomes a figure.
export async function strictProofCardPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['buyerDetail', 'sceneCount'])
      || !textGate(params.buyerDetail, 500)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1 || (params.sceneCount as number) > 30) {
      return block(['proof card corrupt/echo — owner reads buyer detail carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text as not sensitive, guarantee, injection, clearance or unsafe, echoes it through both redactors, and mints a proof card whose label and source text carry it verbatim with a token code displayed as a figure']);
    }
    const value = dry({ sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['proof card withheld']);
    return pass(value, ['dry proof-card plan only — no card planned or rendered here, approval gate untouched']);
  }, 'proof card corrupt (throwing input) — withheld');
}

// 2. originalityLint — screened detail quoted into provider prompt.
export async function strictOriginalityLintPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['topic', 'hook', 'buyerDetail', 'lineCount'])
      || !textGate(params.topic, 200)
      || !textGate(params.hook, 300)
      || !textGate(params.buyerDetail, 500)
      || !Number.isInteger(params.lineCount)
      || (params.lineCount as number) < 1 || (params.lineCount as number) > 30) {
      return block(['originality lint corrupt/echo — owner reads buyer detail carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text as untainted, quotes it verbatim into the provider prompt blocks, echoes it in the lint result and counts secret token and leet codes as supplied numbers used, and throws echoing on a throwing buyer-detail getter']);
    }
    const value = dry({ lineCount: params.lineCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['originality lint withheld']);
    return pass(value, ['dry originality-lint plan only — no prompt built or score emitted here, approval gate untouched']);
  }, 'originality lint corrupt (throwing input) — withheld');
}

// 3. captionRules — screened caption lints passed, repair accepted.
export async function strictCaptionRulesPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['caption', 'label', 'repairedCaption'])
      || !textGate(params.caption, 420)
      || !textGate(params.label, 100)
      || !textGate(params.repairedCaption, 420)) {
      return block(['caption rules corrupt/echo — owner reads a caption carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text as not sensitive, lints it passed and complete, normalises it lint-passed with text id and label verbatim, accepts it as a guarded repair, and throws echoing on a throwing repaired-caption getter']);
    }
    const value = dry({ licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['caption rules withheld']);
    return pass(value, ['dry caption-rules plan only — no caption linted, repaired or shipped here, approval gate untouched']);
  }, 'caption rules corrupt (throwing input) — withheld');
}

// 4. hookScore — screened hook scores and rides thumbnail overlay;
// frame timestamp must sit inside the declared duration (no
// forged clock beyond the reel).
export async function strictHookScorePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hook', 'caption', 'voiceoverLine', 'durationSec', 'frameTimestampSec'])
      || !textGate(params.hook, 300)
      || !textGate(params.caption, 500)
      || !textGate(params.voiceoverLine, 500)
      || !numIn(params.durationSec, 0.5, 60)
      || !numIn(params.frameTimestampSec, 0, 60)
      || (params.frameTimestampSec as number) > (params.durationSec as number)) {
      return block(['hook score corrupt/echo — owner reads a hook carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone text as not sensitive, scores it as a measured hook, carries it verbatim in the caption overlay and thumbnail blueprint, and throws echoing on a throwing hook getter; a frame timestamp beyond the declared duration is a forged clock and blocks']);
    }
    const value = dry({ durationSec: params.durationSec, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['hook score withheld']);
    return pass(value, ['dry hook-score plan only — no score or thumbnail blueprint emitted here, approval gate untouched']);
  }, 'hook score corrupt (throwing input) — withheld');
}

export const BATCH102_OWNER_FIXES: string[] = [
  '1. src/lib/proofCard: widen hasSensitiveIdentifier/sensitiveIdentifierSpans, hasGuaranteeClaim, hasInjectionText and hasClearanceClaim the owner-fold way (secret/token labels incl. squashed forms, spelled and digit-script phone, guaranteeing and other guarantee inflections, leet/homoglyph clearance such as cl34red, disregard/forget/override injection) so hasUnsafeClaimText and both redactors withhold such text and planProofCard/decideProofCard mint no card from it — no label/sourceText echo and no token code displayed as a figure; a digit-script phone in the detail must stop the card, not merely redact inside it.',
  '2. src/lib/originalityLint: widen buyerDetailTainted the same way so screened detail is withheld whole from originalityPromptBlock/concreteSceneBlock/personalAnchoringBlock/creativeCocktailBlock instead of being quoted into the provider prompt, never echoes in lintOriginality evidence, and buyerDetailUsed never counts secret/token/leet codes as supplied numbers; snapshot input getter-safely so a throwing getter fails closed generic, never echoing.',
  '3. src/lib/captionRules: widen captionHasSensitivePattern the same way (and screen guarantee/clearance/injection in lintCreatorCaption/assessCaptionFragment) so such a caption fails lint, is not complete, normalises lint-failed with text/id/label withheld, and guardCaptionRepair never accepts it; snapshot repair args getter-safely so a throwing getter blocks generic.',
  '4. src/lib/hookScore: widen hookTextSensitive/unsafeHookText the same way (via the proofCard screens it already reads) so such hook/caption/voice text scores unmeasured at 0, truncates to no overlay and yields no thumbnail blueprint; snapshot input/scenes getter-safely so a throwing getter fails closed generic, never echoing.',
];

export type Batch102QuotaLane = 'critique' | 'generation';
export interface Batch102QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch102QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch102QuotaLane[], licenceNote: string): Batch102QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH102_HUNT_QUALITY_SPECS: Batch102QualitySpec[] = [
  spec('tarsier-head-swivel-reveal', 'hook/creator material',
    ['critique'], 'creator-owned tarsier footage; any stock licence verbatim, never cleared'),
  spec('galago-ear-fold-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned galago footage; any stock licence verbatim, never cleared'),
  spec('loris-slow-reach-reveal', 'hook/saveability',
    ['critique'], 'creator-owned loris footage; any stock licence verbatim, never cleared'),
  spec('ayeaye-finger-tap-reveal', 'originality/retention',
    ['critique'], 'creator-owned aye-aye footage; any stock licence verbatim, never cleared'),
];
