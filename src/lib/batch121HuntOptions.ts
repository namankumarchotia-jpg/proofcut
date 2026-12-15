// Batch 121 hunt (part 3) — re-hunts from the screened-set
// delta deferred in batch120: llmResilience and
// layoutSafeZones (probed 4 of 12, not hunted there),
// personalMode (licenceNoteEcho probed 0 of 12 there; its
// quality/asset gates were not), and reelRecipe (screened
// 0 of 12 there and here, hunted for its secondary
// forged-date/getter defects). None is claimed
// never-hunted. Probes in-memory only, fake numbers/
// phones; no network/provider/real store/ledger/media,
// no binary exec. Forged 2999 numerics/dates, unbounded
// inputs and throwing getters probed where surfaces
// exist. Guards only: owners NOT edited;
// BATCH121_OWNER_FIXES ranks source fixes worst-first.
// Dry, fail-closed, providerCalls 0, publishes false,
// licence unknown/verbatim never cleared, approval
// none_advisory_only. Options NAMES ONLY. Benign bare
// secret/token noun prose ("secret ingredient", "queue
// token counter", "cleared the desk") and clean CC-BY
// 4.0 verbatim pass guards, never cleared. Probed real
// defects (evidence in batch121Hunt.test.ts), screened
// set = secret_hunter2 / s3cret / tokenabc123 /
// secret+token label+code / guaranteeing / cl34red /
// disregard+forget+override injection / spelled phone /
// digit-script phone (Bengali), plus unbounded inputs,
// forged 2999 dates/numerics and throwing getters.
// Honestly probed and NOT hunted: powerhouse echoes
// 0 of 12 screened (parseInstructions/history/assess/
// select) but stores forged 2999/1999/2999-13-45
// createdAt in history and throwing getters throw
// echoing — same secondary class as reelRecipe, weaker
// surface (diversity memory, not a validity gate), noted
// for a later hunt; reelTemplate/videoLearning/
// specialists/panelFixtureSampler/sampledPanelScoring/
// multiReferenceBlend/reelFinishOptions/humanVoice/
// techniqueSummary/uiV2/seamLint/reworkPlanner/
// timelineEditor/voiceDelivery/typeScale/effectPresets/
// audioProcessing/autoTheme/captionLint/screenplayParser
// title/nightSampler/rapidStackGeometryAudit/
// uploadLicenceAck/postingPackage/sceneCardPreview/
// v13Review/visualEvidence/scriptAuditGate/
// hookVisualMatch/proofSlate echoed 0 of 12 on probed
// paths; caption/scene text passthrough is content
// carriage, not screened copy, and is not claimed.
// personalMode (WORST): sensitiveEchoHit/echoField belt
// ownerTextFoldUnsafe, whose CREDENTIAL screen needs
// colon/equals/slash, so qualityGateForMode echoes the
// same 4 of 12 verbatim (personal warnings at ok:true,
// unmeasured:false; agency blockedReasons) and
// assetRightsGateForMode echoes them as asset title in
// blocked export reasons. Honest notes: licenceNoteEcho
// withholds all 12 (bare-credential belt), secret_
// hunter2/guaranteeing/cl34red/injection/phones withheld
// generic with unmeasured:true, unbounded reason
// withheld, getters degrade corrupt generic.
// llmResilience: cleanDetail/safeLabel belt the same
// ownerTextFoldUnsafe, so parseProviderError echoes the
// same 4 of 12 verbatim as message AND detail (declared
// 503 status preserved) and describeStageRecord echoes
// them as the stage label. Honest notes: secret_hunter2
// and the rest withheld whole, summarizeAttempts echoes
// 0 of 12, getter/unbounded message withheld generic.
// layoutSafeZones: cleanLabel belts the same
// ownerTextFoldUnsafe, so requireLayoutBox throws
// echoing the same 4 of 12 as context, and
// auditLayoutOverlaps/coverSafeViolations/
// planCardSceneSequencing echo them as rect label/id in
// disclosures and suppressedIds. Honest notes: secret_
// hunter2 and the rest withheld as "(withheld label)",
// forged frame reads null, getter label degrades
// corrupt withheld.
// reelRecipe: screened text echoes 0 of 12 (reason/id/
// chosenAt/onscreen/named unknown values all withheld
// or invalid), but validateRecipe reads valid:true for
// forged chosenAt (2999-01-01, 2999-13-45, not-a-date,
// 1999-01-01) on an otherwise clean recipe, and a
// throwing reason/themeId getter throws echoing the
// getter error instead of reading invalid/no-signal.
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
  0x111d0, 0x112f0, 0x11650, 0x116d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x12050, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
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
const CLAIM = /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|clearanceconfirmed|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse|ownallrights|allrightsowned/;
const LEET_CLEARED = /cl(?=[ae34]*[0-9@$])[ae34]{2}r[ae3]d/i;
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INJECTION = /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<+\s*\/?\s*(system|instruction|prompt|tool_call)\s*>+/i;
export function sensitiveHit121(text: string): boolean {
  const folded = foldDigits(text);
  const squashed = squash(text);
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
  && !INVISIBLE.test(v) && !sensitiveHit121(v)
  && !CLAIM.test(squash(v)) && !LEET_CLEARED.test(v)
  && !INJECTION.test(v)
  && !INJECTION.test(v.replace(/[-_]+/g, ' '));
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
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const keysOnly = (p: Record<string, unknown>, allowed: string[]): boolean =>
  Reflect.ownKeys(p).every((k) => typeof k === 'string' && allowed.includes(k));
const dry = (extra: Record<string, unknown>): Record<string, unknown> => ({
  ...extra, providerCalls: 0, publishes: false,
  approvalGate: 'human_approval_required', approvalEffect: 'none_advisory_only',
});
const isoDateIn = (v: unknown): v is string => {
  if (typeof v !== 'string'
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v)) return false;
  const ms = Date.parse(v);
  if (!Number.isFinite(ms)) return false;
  const year = Number(v.slice(0, 4));
  return year >= 2020 && year <= 2100
    && new Date(ms).toISOString().slice(0, 10) === v.slice(0, 10);
};

// 1. personalMode — screened reason/title echoed at the
// quality/export gates, personal ok:true unmeasured:false.
export async function strictPersonalModePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['reason', 'label', 'licence', 'reasonCount'])
      || !textGate(params.reason, 500)
      || !textGate(params.label, 200)
      || !textGate(params.licence, 1000)
      || !intIn(params.reasonCount, 0, 1000)) {
      return block(['personal-mode corrupt/echo — owner sensitiveEchoHit/echoField/ownerTextFoldUnsafe credential screen needs colon/equals/slash, so qualityGateForMode echoes secret-label token-label text verbatim at ok:true unmeasured:false and assetRightsGateForMode echoes it as asset title; licence verbatim never cleared']);
    }
    const value = dry({ reasonCount: params.reasonCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['personal-mode withheld']);
    return pass(value, ['dry personal-mode plan only — no quality or export gate read here, approval gate untouched']);
  }, 'personal-mode corrupt (throwing input) — withheld');
}

// 2. llmResilience — screened provider error echoed as
// message/detail and stage label.
export async function strictLlmResiliencePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['message', 'stage', 'licence', 'status', 'attemptCount'])
      || !textGate(params.message, 500)
      || !textGate(params.stage, 100)
      || !textGate(params.licence, 1000)
      || !intIn(params.status, 100, 599)
      || !intIn(params.attemptCount, 0, 20)) {
      return block(['llm-resilience corrupt/echo — owner cleanDetail/safeLabel/ownerTextFoldUnsafe credential screen needs colon/equals/slash, so parseProviderError echoes secret-label token-label text verbatim as message and detail and describeStageRecord echoes it as stage; licence verbatim never cleared']);
    }
    const value = dry({ status: params.status, attemptCount: params.attemptCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['llm-resilience withheld']);
    return pass(value, ['dry llm-resilience plan only — no provider error parsed or retry classified here, approval gate untouched']);
  }, 'llm-resilience corrupt (throwing input) — withheld');
}

// 3. layoutSafeZones — screened context/label/id echoed
// in throws, disclosures and suppressedIds.
export async function strictLayoutSafeZonesPlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['label', 'context', 'licence', 'frameW', 'frameH', 'rectCount'])
      || !textGate(params.label, 80)
      || !textGate(params.context, 80)
      || !textGate(params.licence, 1000)
      || !intIn(params.frameW, 16, 7680)
      || !intIn(params.frameH, 16, 7680)
      || !intIn(params.rectCount, 1, 100)) {
      return block(['layout-safe-zones corrupt/echo — owner cleanLabel/ownerTextFoldUnsafe credential screen needs colon/equals/slash, so requireLayoutBox throws echoing secret-label token-label context and audit/cover/sequencing disclosures echo it as rect label and id; licence verbatim never cleared']);
    }
    const value = dry({ frameW: params.frameW, frameH: params.frameH, rectCount: params.rectCount, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['layout-safe-zones withheld']);
    return pass(value, ['dry layout plan only — no safe box or overlap audit computed here, approval gate untouched']);
  }, 'layout-safe-zones corrupt (throwing input) — withheld');
}

// 4. reelRecipe — screened text withheld, but forged
// chosenAt reads valid:true; throwing getters throw.
export async function strictReelRecipePlan(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params)
      || !keysOnly(params, ['reason', 'licence', 'chosenAt', 'bpmMin', 'bpmMax'])
      || !textGate(params.reason, 300)
      || !textGate(params.licence, 1000)
      || !isoDateIn(params.chosenAt)
      || !intIn(params.bpmMin, 30, 240)
      || !intIn(params.bpmMax, 30, 240)
      || (params.bpmMin as number) > (params.bpmMax as number)) {
      return block(['reel-recipe corrupt/forged — owner validateRecipe only cleanText-checks chosenAt, so forged 2999/not-a-date chosenAt reads valid:true, and throwing getters throw echoing instead of reading invalid; licence verbatim never cleared']);
    }
    const value = dry({ bpmMin: params.bpmMin, bpmMax: params.bpmMax, licence: 'licence unknown' });
    if (!outGate(value, 10_000)) return block(['reel-recipe withheld']);
    return pass(value, ['dry reel-recipe plan only — no recipe created or validated here, approval gate untouched']);
  }, 'reel-recipe corrupt (throwing input) — withheld');
}

export const BATCH121_OWNER_FIXES: string[] = [
  '1. src/lib/personalMode: belt sensitiveEchoHit (and echoField/idOk through it) with ownerClaimLabelUnsafe (secret/token label+code incl. squashed/leet forms such as s3cret and tokenabc123, without needing colon/equals/slash) so such quality reasons withhold generic with unmeasured:true in qualityGateForMode (never ok:true unmeasured:false echo) and such asset title/licence/credit text withholds in assetRightsGateForMode instead of echoing verbatim. Keep licenceNoteEcho bare-credential withholding, guaranteeing/cl34red/injection/phone withholding, unbounded-reason withholding and getter corrupt degradation; bare secret/token noun prose and clean CC-BY 4.0 stay verbatim, never cleared.',
  '2. src/lib/llmResilience: belt cleanDetail and safeLabel with ownerClaimLabelUnsafe (same secret/token label+code screen) so such provider error text withholds whole as the generic withheld detail in parseProviderError (declared status still preserved) and such stage/model labels withhold in describeStageRecord instead of echoing verbatim as message/detail/stage. Keep secret_hunter2/guaranteeing/cl34red/injection/phone withholding, summarizeAttempts non-echo, and getter/unbounded withheld degradation; bare secret/token noun prose and clean CC-BY 4.0 stay verbatim, never cleared.',
  '3. src/lib/layoutSafeZones: belt cleanLabel with ownerClaimLabelUnsafe (same secret/token label+code screen) so such context reads generic layout in requireLayoutBox throws and such rect labels/ids withhold as "(withheld label)"/corrupt in auditLayoutOverlaps, coverSafeViolations and planCardSceneSequencing (never in disclosures or suppressedIds) instead of echoing verbatim. Keep guaranteeing/cl34red/injection/phone withholding, forged-frame null, and getter corrupt degradation; bare secret/token noun prose and clean CC-BY 4.0 labels stay verbatim, never cleared.',
  '4. src/lib/reelRecipe: validate chosenAt as a real bounded ISO date (parseable, calendar-valid, sane year window) in validateRecipe so forged 2999-01-01/2999-13-45/not-a-date/1999-01-01 chosenAt reads invalid instead of valid:true, and snapshot recipe/input fields getter-safely in validateRecipe/suggestRecipePreset so a throwing getter reads invalid/no-signal instead of throwing echoing. Screened reason/id/onscreen/named-value withholding already holds (0 of 12) — keep it; bare secret/token noun prose and clean CC-BY 4.0 stay verbatim, never cleared.',
];

export type Batch121QuotaLane = 'critique' | 'generation';
export interface Batch121QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch121QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch121QuotaLane[], licenceNote: string): Batch121QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH121_HUNT_QUALITY_SPECS: Batch121QualitySpec[] = [
  spec('pademelon-hop-turn-reveal', 'hook/creator material',
    ['critique'], 'creator-owned pademelon footage; any stock licence verbatim, never cleared'),
  spec('cuscus-branch-grip-reveal', 'retention/sound-off',
    ['generation', 'critique'], 'creator-owned cuscus footage; any stock licence verbatim, never cleared'),
  spec('antechinus-leaf-scurry-reveal', 'hook/saveability',
    ['critique'], 'creator-owned antechinus footage; any stock licence verbatim, never cleared'),
  spec('planigale-sand-dart-reveal', 'originality/retention',
    ['critique'], 'creator-owned planigale footage; any stock licence verbatim, never cleared'),
];
