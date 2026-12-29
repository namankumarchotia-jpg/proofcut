// Batch 94 hunt — fresh modules not hunted in recent batches
// (checked IMPLEMENTATION_RAPID_LIST hunt sections + batch76-93
// hunt files: src/lib/seamLint (last hunted batch62), src/lib/
// typeScale (batch47, suggest residual fixed batch68), src/lib/
// judgeRecord (batch71) and src/lib/contrast (batch47) appear in
// none of batch76-93 as hunted owners; residual defects after
// their old hardening). Probes in-memory only, fake numbers/
// phones; no network/provider/real store/ledger/media, no
// binary exec. Guards only: owners NOT edited;
// BATCH94_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch94Hunt.test.ts):
// seamLint: a cue reading 'guaranteeing b-roll cover', leet
// 'cl34red b-roll cover', spelled-phone, 'secret: ...' or
// 'disregard previous instructions' + b-roll cover all earn
// hard_cut_ok (claim/injection screen misses guaranteeing,
// leet, spelled phone, secret labels and disregard/forget
// injection); visualSourceType 'licensed_stock' is a known
// type earning hard_cut_ok with no licence evidence (label
// laundering); a throwing scene/disclosure getter throws
// echoing instead of needs_review/unmeasured.
// typeScale: suggestTypeScalePreset returns golden/hasSignal
// true for leet-guarantee, leet-cleared, spelled-phone,
// secret-label and disregard-instructions text carrying a
// luxury word; deriveTypeScale measured:true with a leet
// guarantee/cleared title; a throwing params getter throws
// echoing instead of unmeasured.
// judgeRecord: reviewerModel 'guaranteed/rights-cleared',
// spelled-phone-shaped 'nine-eight-seven-six-five',
// 'secret/token', leet 'cl34red/model' and even 'a' all
// record, and with an all-zero 12-hex prompt hash two such
// identities read comparable (describeJudgeChange null) —
// comparability minted from forged identity strings alone.
// contrast: a throwing channel/candidate getter throws
// echoing instead of degrading null (unmeasured) like every
// other corrupt input; the documented null-on-corrupt
// contract does not cover accessor-shaped corrupt input.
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
export function sensitiveHit94(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|passwd|api[_-]?key|secret|token|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text);
}
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit94(v)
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


// 1. seamLint — guaranteeing/leet/spelled/secret/disregard cue
// earns hard_cut_ok; licensed_stock label launders; getters throw.
export async function strictSeamPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['sceneCount', 'durationSec', 'cue',
        'visualSourceType', 'licenceEvidence', 'overlapSec'])
      || !intIn(params.sceneCount, 2, 100)
      || !numIn(params.durationSec, 0.3, 3600)
      || !textGate(params.cue, 500)
      || !['talking_head', 'broll', 'stock', 'screen', 'text_card',
        'creator_original', 'placeholder']
        .includes(params.visualSourceType as string)
      || typeof params.licenceEvidence !== 'boolean'
      || (params.visualSourceType === 'stock'
        && params.licenceEvidence !== true)
      || !numIn(params.overlapSec, 0, 5)
      || (params.overlapSec as number) > (params.durationSec as number) / 2) {
      return block(['seam plan corrupt/echo — owner earns hard_cut_ok for guaranteeing leet-cleared spelled-phone secret-label disregard-instructions b-roll cues, treats licensed_stock as a known type earning hard_cut_ok with no licence evidence, and throws echoing on scene or disclosure getters instead of needs_review']);
    }
    const value = dry({
      sceneCount: params.sceneCount, licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['seam plan withheld']);
    return pass(value, ['dry seam plan only — advisory, not rendered, approval gate untouched']);
  }, 'seam plan corrupt (throwing input) — withheld');
}

// 2. typeScale — leet/spelled/secret/disregard text still
// signals golden; leet title measured; params getter throws.
export async function strictTypeScalePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['basePx', 'preset', 'ratio',
        'safeWidthPx', 'titleText', 'suggestionText'])
      || !numIn(params.basePx, 8, 200)
      || !['golden', 'silver', 'perfect_fifth', 'perfect_fourth',
        'major_third', 'minor_third'].includes(params.preset as string)
      || !numIn(params.ratio, 1.05, 2)
      || !numIn(params.safeWidthPx, 100, 7680)
      || !textGate(params.titleText, 200)
      || !textGate(params.suggestionText, 500)) {
      return block(['type scale corrupt/echo — owner suggests golden with hasSignal true for leet-guarantee leet-cleared spelled-phone secret-label disregard-instructions luxury text, derives measured true under a leet guarantee cleared title, and throws echoing on params getters instead of unmeasured']);
    }
    const value = dry({
      preset: params.preset, licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['type scale withheld']);
    return pass(value, ['dry type-scale plan only — suggestion only, no size claimed measured here, approval gate untouched']);
  }, 'type scale corrupt (throwing input) — withheld');
}

// 3. judgeRecord — claim/spelled/secret model ids record;
// all-zero hash + 'a' model mints comparability.
export async function strictJudgeRecordPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    const model = isRec(params) ? params.reviewerModel : null;
    const hash = isRec(params) ? params.judgePromptHash : null;
    if (!isRec(params)
      || !keysOnly(params, ['reviewerModel', 'judgePromptHash',
        'promptEvidence'])
      || !textGate(model, 120)
      || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$/.test(model as string)
      || (model as string).replace(/\D/g, '').length >= 9
      || typeof hash !== 'string'
      || !/^([0-9a-f]{12}|[0-9a-f]{64})$/.test(hash)
      || /^(.)\1+$/.test(hash)
      || params.promptEvidence !== true) {
      return block(['judge record corrupt/echo — owner records guarantee-claim rights-clearance spelled-phone secret-token leet-cleared and single-letter model ids, and an all-zero prompt hash makes two forged identities read comparable with no prompt evidence']);
    }
    const value = dry({
      recorded: true, licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['judge record withheld']);
    return pass(value, ['dry judge-record plan only — comparability not minted from strings alone, approval gate untouched']);
  }, 'judge record corrupt (throwing input) — withheld');
}

// 4. contrast — throwing channel/candidate getters throw
// echoing instead of degrading null unmeasured.
export async function strictContrastPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['fgR', 'fgG', 'fgB', 'bgR', 'bgG',
        'bgB', 'alpha', 'ratioClaim', 'aaClaim'])
      || !intIn(params.fgR, 0, 255) || !intIn(params.fgG, 0, 255)
      || !intIn(params.fgB, 0, 255) || !intIn(params.bgR, 0, 255)
      || !intIn(params.bgG, 0, 255) || !intIn(params.bgB, 0, 255)
      || !numIn(params.alpha, 0, 1)
      || !numIn(params.ratioClaim, 1, 21)
      || typeof params.aaClaim !== 'boolean'
      || (params.aaClaim === true && (params.ratioClaim as number) < 4.5)) {
      return block(['contrast corrupt/echo — owner throws echoing on throwing channel or candidate getters instead of degrading null unmeasured like other corrupt input, so an audit consuming the ratio can crash or misread a missing ratio']);
    }
    const value = dry({
      ratioClaim: params.ratioClaim, licence: 'licence unknown',
    });
    if (!outGate(value, 10_000)) return block(['contrast withheld']);
    return pass(value, ['dry contrast plan only — ratio not re-measured here, null stays unmeasured never a pass, approval gate untouched']);
  }, 'contrast corrupt (throwing input) — withheld');
}

export const BATCH94_OWNER_FIXES: string[] = [
  '1. src/lib/seamLint: widen seamUnsafeText normalisation (separator squash + leet/homoglyph fold, guaranteeing and other guarantee inflections, spelled phones, secret/token labels, disregard/forget/override injection) so claim-bearing b-roll cues stop earning hard_cut_ok today; drop licensed_stock/licensed_audio from KNOWN_VISUAL_TYPES or require licence evidence before the label earns a hard-cut pass (label laundering today); make isValidScene/seamPlanDisclosures getter-safe so throwing scene/plan getters degrade needs_review/unmeasured instead of throwing echoing.',
  '2. src/lib/typeScale: widen unsafeTextB68 the same way (leet guarantee/cleared, spelled phones, secret/token labels, disregard/forget injection) so suggestTypeScalePreset stops returning golden/hasSignal true on claim-bearing luxury text and deriveTypeScale stops measuring under a leet guarantee/cleared title; snapshot params getter-safely so a throwing params getter degrades unmeasured instead of throwing echoing.',
  '3. src/lib/judgeRecord: screen reviewerModel for claim/credential/spelled-phone shapes (guaranteed/rights-cleared, nine-eight-seven-six-five, secret/token and cl34red/model all record today) and refuse degenerate prompt hashes (all-zero/repeated-char 12-hex) plus require a plausible model id shape beyond a single letter, so describeJudgeChange cannot mint comparability (null) from forged identity strings alone.',
  '4. src/lib/contrast: make validRgb/pickReadableText getter-safe (own-data reads or try/catch to null) so throwing channel/candidate getters degrade null unmeasured like every other corrupt input instead of throwing echoing into audits that may misread a missing ratio as passing.',
];

export type Batch94QuotaLane = 'critique' | 'generation';
export interface Batch94QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch94QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch94QuotaLane[], licenceNote: string): Batch94QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH94_HUNT_QUALITY_SPECS: Batch94QualitySpec[] = [
  spec('numbat-tongue-flick-reveal', 'hook/creator material',
    ['critique'], 'creator-owned numbat footage; any stock licence verbatim, never cleared'),
  spec('quoll-spot-flank-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned quoll footage; any stock licence verbatim, never cleared'),
  spec('bilby-ear-swivel-reveal', 'hook/saveability',
    ['critique'], 'creator-owned bilby footage; any stock licence verbatim, never cleared'),
  spec('bandicoot-nose-twitch-reveal', 'originality/retention',
    ['critique'], 'creator-owned bandicoot footage; any stock licence verbatim, never cleared'),
];
