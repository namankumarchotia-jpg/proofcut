// Batch 97 hunt part C — fresh modules not hunted in recent
// batches (checked batch76-96 hunt owner lists: src/lib/proofSlate
// last hunted batch60, src/lib/stanceDetector batch62,
// src/lib/allSpheres batch64, src/lib/layoutSafeZones batch57;
// guidedTake/googleChatAuth/fullAuto/providerCapabilities are
// batch96 and personalMode/llmResilience/contentSniff/
// ffmpegFilters batch95, all untouched). Probes in-memory only,
// fake numbers/phones; no network/provider/real store/ledger/
// media, no binary exec. Guards only: owners NOT edited;
// BATCH97_OWNER_FIXES ranks source fixes worst-first. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch97Hunt.test.ts):
// proofSlate: proofSealLabel('toString'/'constructor') returns
// the inherited Object.prototype function instead of throwing
// (SEAL_BASE prototype lookup), and an attested Approved seal
// prints secret/token/spelled-phone/disregard/leet-cleared/
// guaranteeing detail verbatim; slateStripText prints the same
// secret value; throwing opts/pair getters throw echoing.
// stanceDetector: stanceSensitiveHit misses secret/token
// labels, spelled phone, guaranteeing, leet-cleared and
// disregard/forget injection, so those lines earn verdict:true
// completePhrase:true at the approval-gate read; a control
// character line also verdicts; a throwing-toString input
// throws echoing instead of reading unmeasured.
// allSpheres: generationPreflight returns ok:true for a hook
// carrying secret/guaranteeing, disregard/spelled-phone or
// leet-cleared text; readinessScorecard echoes secret label +
// token/guaranteeing detail at 100% ready; knowledgeConfidence
// grants hardRuleAllowed/strong/100 with 1000 sources for
// n=10; throwing input/signal getters throw echoing.
// layoutSafeZones: overlap/cover disclosures echo secret,
// guaranteeing and spelled-phone labels verbatim (label screen
// misses all three); a 0.4px fractional overlap discloses as
// intersecting by 0px; throwing rect/params/blocked/box
// getters throw echoing instead of unmeasured.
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
export function sensitiveHit97(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|passwd|api[_-]?key|secret|token|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(text);
}
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit97(v)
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

// 1. proofSlate — prototype variant returns a function;
// Approved seal/strip print secret/guaranteeing detail.
export async function strictProofSealPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['variant', 'detail', 'humanApprovalAttested', 'stripLabel', 'stripValue'])
      || !['decision', 'approved', 'blocked', 'evidence', 'hypothesis'].includes(params.variant as string)
      || !textGate(params.detail, 80)
      || typeof params.humanApprovalAttested !== 'boolean'
      || (params.variant === 'approved' && params.humanApprovalAttested !== true)
      || !textGate(params.stripLabel, 20)
      || !textGate(params.stripValue, 80)) {
      return block(['proof seal corrupt/echo — owner returns the inherited prototype function for toString or constructor seal variants instead of throwing, prints secret-label token-label spelled-phone disregard leet-cleared and guaranteeing detail verbatim on an attested approved seal and in the slate strip, and throws echoing on options or strip-pair getters']);
    }
    const value = dry({ variant: params.variant, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['proof seal withheld']);
    return pass(value, ['dry proof-seal plan only — no seal printed here, attestation is caller-declared, approval gate untouched']);
  }, 'proof seal corrupt (throwing input) — withheld');
}

// 2. stanceDetector — secret/guaranteeing/disregard/spelled
// lines earn verdict + completePhrase; toString throws echoing.
export async function strictStanceVerdictPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['line', 'verdict', 'completePhrase', 'unmeasured'])
      || !textGate(params.line, 300)
      || typeof params.verdict !== 'boolean'
      || typeof params.completePhrase !== 'boolean'
      || typeof params.unmeasured !== 'boolean'
      || (params.unmeasured === true && params.verdict !== false)
      || (params.completePhrase === true && params.verdict !== true)) {
      return block(['stance verdict corrupt/echo — owner stance screen misses secret-label token-label spelled-phone guaranteeing leet-cleared and disregard or forget injection text so those lines earn a verdict with a complete phrase at the approval-gate read, a control-character line verdicts too, and a throwing-toString input throws echoing instead of reading unmeasured']);
    }
    const value = dry({ verdict: params.verdict, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['stance verdict withheld']);
    return pass(value, ['dry stance plan only — stance not judged here, human judges stance, approval gate untouched']);
  }, 'stance verdict corrupt (throwing input) — withheld');
}

// 3. allSpheres — preflight ok on secret/guaranteeing hook;
// readiness 100% echoing secret; sources>n hard rule; getters.
export async function strictGenerationPreflightPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['hook', 'sceneCount', 'totalSec', 'wordsPerSec', 'ok', 'signalLabel', 'signalDetail', 'readinessPercent', 'sampleSize', 'sourceCount', 'licenceKnown', 'provenanceVerified', 'hardRuleAllowed'])
      || !textGate(params.hook, 500)
      || !intIn(params.sceneCount, 1, 100)
      || !numIn(params.totalSec, 0.1, 600)
      || !numIn(params.wordsPerSec, 0, 3.2)
      || params.ok !== true
      || !textGate(params.signalLabel, 300)
      || !textGate(params.signalDetail, 1000)
      || !intIn(params.readinessPercent, 0, 100)
      || !intIn(params.sampleSize, 0, 100_000)
      || !intIn(params.sourceCount, 0, 1000)
      || (params.sourceCount as number) > (params.sampleSize as number)
      || typeof params.licenceKnown !== 'boolean'
      || typeof params.provenanceVerified !== 'boolean'
      || typeof params.hardRuleAllowed !== 'boolean'
      || (params.hardRuleAllowed === true
        && !((params.sampleSize as number) >= 10
          && (params.sourceCount as number) >= 3
          && params.licenceKnown === true
          && params.provenanceVerified === true))) {
      return block(['generation preflight corrupt/echo — owner returns ok true for a hook carrying secret guaranteeing disregard spelled-phone or leet-cleared text, echoes a secret readiness label and token guaranteeing detail at one hundred percent ready, grants a hard rule at strong confidence with a thousand sources for ten samples, and throws echoing on input or signal getters']);
    }
    const value = dry({ sceneCount: params.sceneCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['generation preflight withheld']);
    return pass(value, ['dry preflight plan only — nothing generated here, licence verbatim, approval gate untouched']);
  }, 'generation preflight corrupt (throwing input) — withheld');
}

// 4. layoutSafeZones — disclosures echo secret/guaranteeing/
// spelled labels; 0.4px overlap discloses 0px; getters throw.
export async function strictLayoutAuditPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['label', 'frameW', 'frameH', 'x', 'y', 'w', 'h', 'overlapW', 'overlapH'])
      || !textGate(params.label, 80)
      || params.frameW !== 1080
      || params.frameH !== 1920
      || !intIn(params.x, 120, 888)
      || !intIn(params.y, 480, 1248)
      || !intIn(params.w, 1, 768)
      || !intIn(params.h, 1, 768)
      || (params.x as number) + (params.w as number) > 888
      || (params.y as number) + (params.h as number) > 1248
      || !intIn(params.overlapW, 1, 768)
      || !intIn(params.overlapH, 1, 768)) {
      return block(['layout audit corrupt/echo — owner overlap and cover disclosures echo secret guaranteeing and spelled-phone labels verbatim because the label screen misses all three, a fractional sub-pixel overlap discloses as intersecting by zero pixels, and throwing rect params blocked-window or box getters throw echoing instead of reading unmeasured']);
    }
    const value = dry({ frameW: params.frameW, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['layout audit withheld']);
    return pass(value, ['dry layout plan only — nothing rendered here, safe zones unchanged, approval gate untouched']);
  }, 'layout audit corrupt (throwing input) — withheld');
}

export const BATCH97_OWNER_FIXES: string[] = [
  '1. src/lib/proofSlate: own-key check the seal variant (Object.hasOwn(SEAL_BASE, variant)) so toString/constructor/__proto__ throw RangeError instead of returning the inherited prototype function as the seal label; widen cleanField the owner-fold way (secret/token labels, spelled phone, guaranteeing and other guarantee inflections, leet/homoglyph clearance, disregard/forget/override injection, control characters) so an attested Approved seal and the slate strip withhold that detail/value instead of printing it verbatim; snapshot opts/fields/pairs getter-safely so throwing getters throw the generic RangeError, never echoing.',
  '2. src/lib/stanceDetector: widen stanceSensitiveHit/STANCE_CLAIM the same way (secret/token labels, spelled phone, all digit scripts, guaranteeing, leet/homoglyph clearance, disregard/forget/override injection) and refuse control characters, so those lines read unmeasured with no verdict instead of verdict:true completePhrase:true at the approval-gate read; accept only string input in normalizeStanceLine (non-strings read unmeasured) so a throwing-toString object cannot throw echoing.',
  '3. src/lib/allSpheres: widen sensitiveHit/claimHit the same way (secret/token, spelled phone, guaranteeing, leet clearance, disregard/forget injection) so generationPreflight withholds a secret/guaranteeing/disregard/leet hook or scene text instead of ok:true and readinessScorecard counts secret/token/guaranteeing signals corrupt instead of echoing them at 100% ready; require sourceCount <= sampleSize in knowledgeConfidence (1000 sources for n=10 grants hardRuleAllowed/strong/100 today); snapshot input/scenes/signals getter-safely so throwing getters degrade corrupt/unmeasured, never throw echoing.',
  '4. src/lib/layoutSafeZones: widen sensitiveLabel/cleanLabel the same way (secret/token labels, spelled phone, guaranteeing, leet clearance, disregard/forget injection) so overlap, cover and sequencing disclosures withhold those labels instead of echoing them verbatim; require integer rect geometry (or disclose fractional extents unrounded) so a 0.4px overlap no longer discloses as intersecting by 0px; snapshot rects/params/blocked windows/boxes getter-safely so throwing getters read corrupt/unmeasured or the generic layout error, never throw echoing.',
];

export type Batch97QuotaLane = 'critique' | 'generation';
export interface Batch97QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch97QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch97QuotaLane[], licenceNote: string): Batch97QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH97_HUNT_QUALITY_SPECS: Batch97QualitySpec[] = [
  spec('saola-horn-glint-reveal', 'hook/creator material',
    ['critique'], 'creator-owned saola footage; any stock licence verbatim, never cleared'),
  spec('vaquita-surface-roll-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned vaquita footage; any stock licence verbatim, never cleared'),
  spec('markhor-horn-spiral-reveal', 'hook/saveability',
    ['critique'], 'creator-owned markhor footage; any stock licence verbatim, never cleared'),
  spec('solenodon-snout-probe-reveal', 'originality/retention',
    ['critique'], 'creator-owned solenodon footage; any stock licence verbatim, never cleared'),
];
