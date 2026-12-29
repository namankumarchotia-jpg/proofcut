// Batch 113 hunt (part 3) — modules not hunted recently
// (qualityPipeline batch61, guidedRecording batch69,
// visualEvidence batch71, proofStats batch56; none in
// batches 100-112 hunt sections of
// IMPLEMENTATION_RAPID_LIST.md; no src/lib batch113 files
// existed at hunt start). Probes in-memory only, fake
// numbers/phones; no network/provider/real store/ledger/
// media, no binary exec. Guards only: owners NOT edited;
// BATCH113_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// unknown/verbatim never cleared, approval none_advisory_
// only. Options NAMES ONLY. Benign bare secret/token noun
// prose ("secret ingredient", "queue token counter",
// "cleared the desk") and clean CC-BY 4.0 verbatim pass
// guards, never cleared. Probed real defects (evidence in
// batch113Hunt.test.ts), screened set = secret_hunter2 /
// s3cret / tokenabc123 / secret+token label+code /
// guaranteeing / cl34red / disregard+forget+override
// injection / spelled phone / digit-script phone (Bengali),
// plus forged 2999/pre-2020 clocks, unbounded inputs,
// throwing getters echoing:
// qualityPipeline (WORST): sensitiveTextHit false and the
// older CAPTION_CLAIM copy misses the set, so
// buildAssCaptions burns all but the digit-script phone
// verbatim into the exported ASS Dialogue line; a throwing
// scenes/caption getter throws echoing instead of the
// generic burn-withheld error. Honest note: digit-script
// phone caption refused generic.
// visualEvidence: older unsafeText copy misses the set, so
// sanitize/measure store all but the digit-script phone
// verbatim as method and layout-rect label in persisted
// evidence; a pre-2020 (1999) measuredAt is kept as
// measured. Honest notes: digit-script phone withheld,
// 2999 measuredAt drops the record, getter drops it.
// guidedRecording: lineOk older copy misses most of the
// set, so buildGuidedRecordingPlan plans all but
// disregard/forget/digit-script phone verbatim as a line
// to read aloud and guidedTeleprompterState shows it as
// the current reading line; a throwing lines getter
// throws echoing. Honest notes: disregard/forget and
// digit-script phone lines withheld.
// proofStats: no text screen at all, so 15 rows whose ids
// carry the whole screened set (incl. digit-script phone)
// count as measured Reels minting sufficiency 'sufficient'
// + canClaimPattern true; 5000 rows unbounded and 5000
// corrupt rows flood a ~400k-char sufficiency notice; a
// throwing row/post getter throws echoing. Honest note:
// warnings redact raw ids/urls, never echo them.
// measuredAt drops the record, getter drops it.
// beatSnappedRecut: scene-id screen is phone-like only, so
// all but the digit-script phone validate ok+applyable as
// a scene id, echo in plan scenes/boundaries/fingerprint
// and apply on approval; unknown beatMap.source is quoted
// verbatim in errors for the whole set. Honest notes:
// digit-script phone id refused generic, getter fail-closed.
// creator ids (selectUsedMaterialsForRun selects them).
// Honest notes: getter-safe and bounded already, ASCII
// phone-like ids refused.
// goldenSet: buildAgreementReport echoes all but
// guaranteeing verbatim in the report basis and mints the
// agreement report; a throwing case getter echoes out of
// it. Honest notes: guaranteeing basis IS refused,
// evaluateGoldenCase withholds forged/getter cases.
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
export function sensitiveHit113(text: string): boolean {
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
  && !INVISIBLE.test(v) && !sensitiveHit113(v)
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


// 1. qualityPipeline — screened caption burned verbatim
// into the exported ASS Dialogue line.
export async function strictQualityPipelinePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['caption', 'sceneCount', 'totalDurationSec'])
      || !textGate(params.caption, 300)
      || !Number.isInteger(params.sceneCount)
      || (params.sceneCount as number) < 1
      || (params.sceneCount as number) > 100
      || !numIn(params.totalDurationSec, 0.1, 3600)) {
      return block(['quality pipeline corrupt/echo — owner sensitiveTextHit/CAPTION_CLAIM older copy burns caption text carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone content verbatim into the exported ASS Dialogue line, and throws echoing on a throwing getter instead of the generic burn-withheld error']);
    }
    const value = dry({ sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['quality pipeline withheld']);
    return pass(value, ['dry quality-pipeline plan only — no caption screened, burned or exported here, approval gate untouched']);
  }, 'quality pipeline corrupt (throwing input) — withheld');
}

// 2. visualEvidence — screened method/rect label stored
// verbatim in persisted evidence; pre-2020 clock kept.
const plausibleClock = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 40
  && Number.isFinite(Date.parse(v))
  && Date.parse(v) >= Date.UTC(2020, 0, 1)
  && Date.parse(v) <= Date.now() + 5 * 60_000;
export async function strictVisualEvidencePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['method', 'rectLabel', 'source', 'measuredAt', 'rectCount'])
      || !textGate(params.method, 600)
      || !textGate(params.rectLabel, 80)
      || (params.source !== 'ass_layout' && params.source !== 'caller_measured'
        && params.source !== 'none')
      || !plausibleClock(params.measuredAt)
      || !Number.isInteger(params.rectCount)
      || (params.rectCount as number) < 0
      || (params.rectCount as number) > 40) {
      return block(['visual evidence corrupt/echo — owner older unsafeText copy stores method/rect-label text carrying secret-label token-label guaranteeing leet-cleared disregard forget override injection or spelled-phone content verbatim in sanitised persisted evidence, and keeps a pre-2020 measuredAt as measured']);
    }
    const value = dry({ source: params.source, rectCount: params.rectCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['visual evidence withheld']);
    return pass(value, ['dry visual-evidence plan only — no evidence measured, sanitised, stored or audited here, approval gate untouched']);
  }, 'visual evidence corrupt (throwing input) — withheld');
}

// 3. guidedRecording — screened line planned to read
// aloud and shown as the teleprompter reading line.
export async function strictGuidedRecordingPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['line', 'lineCount', 'pauseAfterSec'])
      || !textGate(params.line, 500)
      || !Number.isInteger(params.lineCount)
      || (params.lineCount as number) < 1
      || (params.lineCount as number) > 100
      || !numIn(params.pauseAfterSec, 0, 10)) {
      return block(['guided recording corrupt/echo — owner lineOk older copy plans line text carrying secret-label token-label guaranteeing leet-cleared override injection or spelled-phone content verbatim as a segment to read aloud, shows it as the teleprompter current reading line, and throws echoing on a throwing getter']);
    }
    const value = dry({ lineCount: params.lineCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['guided recording withheld']);
    return pass(value, ['dry guided-recording plan only — no line planned, prompted or recorded here, approval gate untouched']);
  }, 'guided recording corrupt (throwing input) — withheld');
}

// 4. proofStats — screened outcome ids mint sufficient
// sufficiency + pattern claim; unbounded rows/warnings.
export async function strictProofStatsPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['outcomeId', 'format', 'outcomeCount', 'views'])
      || !textGate(params.outcomeId, 120)
      || (params.format !== 'reel' && params.format !== 'carousel'
        && params.format !== 'still_post')
      || !Number.isInteger(params.outcomeCount)
      || (params.outcomeCount as number) < 1
      || (params.outcomeCount as number) > 200
      || !Number.isInteger(params.views)
      || (params.views as number) < 0
      || (params.views as number) > 1_000_000_000) {
      return block(['proof stats corrupt/echo — owner has no text screen, so outcome rows whose ids carry secret-label token-label guaranteeing leet-cleared disregard forget override injection spelled-phone or digit-script-phone text count as measured Reels minting sufficient sufficiency and a pattern claim, rows and warnings are unbounded, and a throwing getter throws echoing']);
    }
    const value = dry({ format: params.format, outcomeCount: params.outcomeCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['proof stats withheld']);
    return pass(value, ['dry proof-stats plan only — no outcome counted, summarised or pattern-claimed here, approval gate untouched']);
  }, 'proof stats corrupt (throwing input) — withheld');
}

export const BATCH113_OWNER_FIXES: string[] = [
  '1. src/lib/qualityPipeline: belt sensitiveTextHit/CAPTION_CLAIM with the ownerTextFold/proofCard screen (secret/token label+code incl. squashed/leet forms such as secret_hunter2, s3cret and tokenabc123, guaranteeing and other guarantee inflections, leet clearance such as cl34red, disregard/forget/override injection, spelled phone; digit-script phone already folded) so such onScreenCaption text withholds the ASS burn generic, never a Dialogue line in the exported captions; snapshot input/scenes getter-safely so a throwing getter throws only the generic burn-withheld error, never echoing. Bare secret/token noun prose stays burnable.',
  '2. src/lib/visualEvidence: replace the older unsafeText copy with the same belt (secret/token label+code incl. squashed/leet, guaranteeing, cl34red, disregard/forget/override injection, spelled phone; digit-script phone already folded) so such method and layout-rect label text is withheld generic in measureVisualEvidence and sanitizeVisualEvidence instead of stored verbatim in persisted evidence; reject pre-2020 measuredAt in cleanMeasuredAt with the plausible-clock rule so a forged old clock is unmeasured, not measured. Keep the existing 2999 drop and getter-safe drop.',
  '3. src/lib/guidedRecording: belt lineOk with the same screen (secret/token label+code incl. squashed/leet, guaranteeing, cl34red, override alongside disregard/forget injection, spelled phone; digit-script phone already folded) so such lines are withheld, never planned segments to read aloud and never the guidedTeleprompterState current/next reading line (planOk revalidation must use the belted lineOk); snapshot params/lines getter-safely in buildGuidedRecordingPlan so a throwing getter fails closed generic, never echoing.',
  '4. src/lib/proofStats: screen outcome id/postedUrl/format with the same belt so rows carrying secret/token label+code incl. squashed/leet, guaranteeing, cl34red, disregard/forget/override injection, spelled or digit-script phone text are excluded with a redacted warning and can never count as measured Reels toward sufficient sufficiency or canClaimPattern; bound outcomesInput (5000 rows must not mint an unbounded summary) and cap warnings/sufficiencyNotice (5000 corrupt rows must not flood a ~400k-char notice); snapshot baseline/rows/post getter-safely in computeProofSummary/interpretPostOutcome so a throwing getter fails closed generic, never echoing. Keep the existing raw-id/url redaction in warnings.',
];

export type Batch113QuotaLane = 'critique' | 'generation';
export interface Batch113QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch113QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch113QuotaLane[], licenceNote: string): Batch113QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH113_HUNT_QUALITY_SPECS: Batch113QualitySpec[] = [
  spec('snow-leopard-tail-curl-reveal', 'hook/creator material',
    ['critique'], 'creator-owned snow leopard footage; any stock licence verbatim, never cleared'),
  spec('pallas-cat-fluff-tail-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned Pallas cat footage; any stock licence verbatim, never cleared'),
  spec('sand-cat-ear-swivel-reveal', 'hook/saveability',
    ['critique'], 'creator-owned sand cat footage; any stock licence verbatim, never cleared'),
  spec('black-footed-cat-night-prowl-reveal', 'originality/retention',
    ['critique'], 'creator-owned black-footed cat footage; any stock licence verbatim, never cleared'),
];
